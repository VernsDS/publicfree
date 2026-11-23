const dns = require('dns');
const https = require('https');
const {
    normalizeName,
    normalizeTarget,
    isLegacyVercelTarget,
    isPrivateOrReservedIp
} = require('./validators');

const DNS_PUBLIC_SERVERS = ['1.1.1.1', '8.8.8.8'];

const readDns = async (fqdn) => {
    const resolver = new dns.promises.Resolver({ timeout: 3500, tries: 1 });
    resolver.setServers(DNS_PUBLIC_SERVERS);

    const safe = (promise) => promise.catch(() => []);
    const [cname, a, aaaa] = await Promise.all([
        safe(resolver.resolveCname(fqdn)),
        safe(resolver.resolve4(fqdn)),
        safe(resolver.resolve6(fqdn))
    ]);

    const result = {
        cname: String(cname[0] || '').replace(/\.$/, ''),
        addresses: a.concat(aaaa)
    };

    if (result.cname || result.addresses.length) return result;

    try {
        const found = await dns.promises.lookup(fqdn, { all: true });
        result.addresses = found.map((item) => item.address);
    } catch {
        // Record has not propagated yet
    }

    return result;
};

const probeHttps = (hostname, pinnedIp) =>
    new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
            if (settled) return;
            settled = true;
            resolve(value);
        };

        const req = https.request(
            {
                host: pinnedIp,
                servername: hostname,
                port: 443,
                path: '/',
                method: 'GET',
                rejectUnauthorized: false,
                timeout: 6000,
                headers: {
                    Host: hostname,
                    'User-Agent': 'PublicFree-DomainChecker/2.0'
                }
            },
            (res) => {
                let body = '';
                res.setEncoding('utf8');
                res.on('data', (chunk) => {
                    if (body.length < 1500) body += String(chunk).slice(0, 1500 - body.length);
                });
                res.on('end', () => {
                    const socket = res.socket;
                    const cert =
                        socket && typeof socket.getPeerCertificate === 'function'
                            ? socket.getPeerCertificate()
                            : null;

                    finish({
                        ok: true,
                        status: res.statusCode,
                        server: String(res.headers.server || ''),
                        body,
                        certificate:
                            cert && cert.fingerprint
                                ? { cn: cert.subject?.CN || '', issuer: cert.issuer?.O || '' }
                                : null
                    });
                });
                res.on('error', () =>
                    finish({
                        ok: true,
                        status: res.statusCode,
                        server: String(res.headers.server || ''),
                        body,
                        certificate: null
                    })
                );
            }
        );

        req.on('timeout', () => {
            req.destroy();
            finish({ ok: false, error: 'TIMEOUT' });
        });
        req.on('error', (error) => finish({ ok: false, error: error.code || error.message }));
        req.end();
    });

const checkDomainRecord = async (record) => {
    const fqdn = normalizeName(record.name);
    const type = String(record.type || 'A').toUpperCase();
    const storedTarget = normalizeTarget(record.target);
    const lookup = await readDns(fqdn);
    const resolved = Boolean(lookup.cname) || lookup.addresses.length > 0;

    const base = {
        name: fqdn,
        type,
        target: storedTarget,
        dns: { cname: lookup.cname || null, addresses: lookup.addresses },
        http: null,
        status: 'pending',
        title: 'Menunggu propagasi DNS',
        message: 'Record belum terbaca di DNS publik. Biasanya perlu 1–5 menit setelah dibuat.',
        hint: 'Klik "Cek" beberapa saat lagi. Jika masih kosong setelah 10 menit, hapus lalu buat ulang.',
        checkedAt: new Date().toISOString()
    };

    if (!resolved) return base;

    if (type === 'CNAME' && lookup.cname && !lookup.addresses.length) {
        return {
            ...base,
            status: 'dead_target',
            title: 'Target CNAME tidak bisa di-resolve',
            message: `${fqdn} mengarah ke ${lookup.cname}, tetapi domain tujuan tidak memiliki alamat IP (NXDOMAIN).`,
            hint: 'Pastikan target CNAME masih aktif dan ditulis persis seperti yang diberikan penyedia hosting.'
        };
    }

    if (type === 'CNAME' && lookup.cname && storedTarget && lookup.cname !== storedTarget) {
        return {
            ...base,
            status: 'dns_mismatch',
            title: 'DNS mengarah ke target berbeda',
            message: `DNS publik mengarah ke ${lookup.cname}, bukan ${storedTarget}.`,
            hint: 'Hapus subdomain ini lalu buat ulang dengan target CNAME yang benar.'
        };
    }

    if (type === 'A' && storedTarget && !lookup.addresses.includes(storedTarget)) {
        return {
            ...base,
            status: 'dns_mismatch',
            title: 'IP di DNS berbeda',
            message: `DNS publik mengarah ke ${lookup.addresses.join(', ')}, bukan ${storedTarget}.`,
            hint: 'Hapus subdomain ini lalu buat ulang dengan IP publik yang benar, atau tunggu cache DNS kedaluwarsa.'
        };
    }

    // SSRF safeguard: never probe internal, loopback, or metadata IP addresses
    const publicIp = lookup.addresses.find((addr) => !isPrivateOrReservedIp(addr));
    if (!publicIp) {
        return {
            ...base,
            status: 'dns_mismatch',
            title: 'Target mengarah ke jaringan privat',
            message: `DNS mengarah ke alamat IP non-publik (${lookup.addresses.join(', ')}), sehingga tidak dapat diperiksa dari internet.`,
            hint: 'Gunakan alamat IP publik VPS atau target CNAME hosting publik.'
        };
    }

    const http = await probeHttps(fqdn, publicIp);
    base.http = http.ok
        ? { status: http.status, server: http.server || null, certificate: http.certificate || null }
        : { status: null, server: null, error: http.error || 'UNKNOWN' };

    const targetHints = `${lookup.cname} ${storedTarget}`;
    const targetIsVercel = /vercel-dns/i.test(targetHints);
    const legacy = targetIsVercel && isLegacyVercelTarget(lookup.cname || storedTarget);
    const vercelHint = legacy
        ? 'Target cname.vercel-dns.com adalah target lama. Buka Vercel → Project → Settings → Domains untuk menyalin CNAME unik (xxxx.vercel-dns-017.com).'
        : 'Buka Vercel → pilih project → Settings → Domains → Add, lalu masukkan subdomain ini agar Vercel menerbitkan sertifikat otomatis.';

    if (http.ok) {
        if (http.status >= 200 && http.status < 400) {
            return {
                ...base,
                status: 'active',
                title: 'Aktif & Terhubung',
                message: `${fqdn} merespons normal (HTTP ${http.status}${http.server ? ` via ${http.server}` : ''}).`,
                hint: ''
            };
        }

        if (targetIsVercel && /DEPLOYMENT_NOT_FOUND|NOT_FOUND/i.test(http.body || '')) {
            return {
                ...base,
                status: 'vercel_not_configured',
                title: 'Vercel belum mengenali domain ini',
                message:
                    'DNS sudah sesuai, tetapi Vercel membalas DEPLOYMENT_NOT_FOUND. Domain belum ditambahkan ke project Vercel atau CNAME tidak cocok.',
                hint: vercelHint
            };
        }

        if (http.status === 401 || http.status === 403) {
            return {
                ...base,
                status: 'protected',
                title: `Domain dilindungi (HTTP ${http.status})`,
                message: `Server merespons tetapi menolak akses publik (HTTP ${http.status}).`,
                hint: targetIsVercel
                    ? 'Nonaktifkan Deployment Protection di Vercel (Settings → Deployment Protection) agar dapat diakses publik.'
                    : 'Periksa proteksi server seperti Basic Auth Nginx, IP allowlist, atau middleware autentikasi.'
            };
        }

        if (http.status >= 500) {
            return {
                ...base,
                status: 'server_error',
                title: 'Server tujuan mengalami error',
                message: `Domain merespons dengan HTTP ${http.status}${http.server ? ` dari ${http.server}` : ''}.`,
                hint: 'Cek log aplikasi di server tujuan. Untuk VPS, pastikan service aktif dan Nginx meneruskan ke port yang tepat.'
            };
        }

        return {
            ...base,
            status: 'pending',
            title: `Merespons HTTP ${http.status}`,
            message: 'Domain sudah tersambung, tetapi halaman utama belum mengembalikan respons 200 OK.',
            hint: 'Periksa konfigurasi routing aplikasi di server tujuan.'
        };
    }

    const error = String(http.error || 'UNKNOWN');

    if (['ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT', 'TIMEOUT'].includes(error)) {
        return {
            ...base,
            status: 'unreachable',
            title: 'Server tujuan tidak merespons',
            message: `DNS mengarah ke ${lookup.addresses.join(', ') || fqdn}, tetapi port 443 tidak menjawab (${error}).`,
            hint: 'Untuk VPS: pastikan web berjalan (curl http://127.0.0.1:PORT), reverse proxy Nginx aktif, firewall membuka port 80/443, dan SSL terpasang.'
        };
    }

    return {
        ...base,
        status: 'no_certificate',
        title: targetIsVercel ? 'Vercel belum menerbitkan SSL' : 'Sertifikat SSL belum siap',
        message: `Koneksi HTTPS ditutup sebelum sertifikat dikirim (${error}). Biasanya domain belum terdaftar di hosting tujuan.`,
        hint: targetIsVercel ? vercelHint : `Pasang sertifikat SSL di server, contoh: certbot --nginx -d ${fqdn}`
    };
};

module.exports = {
    readDns,
    checkDomainRecord
};
