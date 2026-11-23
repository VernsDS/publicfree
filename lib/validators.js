const net = require('net');
const { PUBLIC_DOMAIN, RESERVED_SUBDOMAINS, VERCEL_LEGACY_TARGETS } = require('./config');

const SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/;

const normalizeName = (value) =>
    String(value || '')
        .trim()
        .toLowerCase()
        .replace(/\.$/, '');

const normalizeTarget = (value) =>
    String(value || '')
        .trim()
        .toLowerCase()
        .replace(/\.$/, '');

const isValidIpv4 = (value) => {
    const str = String(value || '').trim();
    const parts = str.split('.');
    if (parts.length !== 4) return false;
    return parts.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
};

/**
 * Checks whether an IPv4 or IPv6 address belongs to private, loopback,
 * link-local, carrier-grade NAT, multicast, or unspecified ranges.
 * Used both to reject internal A-record targets and to prevent SSRF probes.
 */
const isPrivateOrReservedIp = (ipRaw) => {
    const ip = String(ipRaw || '').trim().toLowerCase();
    const ipVersion = net.isIP(ip);
    if (ipVersion === 0) return true;

    if (ipVersion === 4) {
        const [a, b] = ip.split('.').map(Number);
        if (a === 0) return true; // 0.0.0.0/8
        if (a === 10) return true; // 10.0.0.0/8
        if (a === 127) return true; // 127.0.0.0/8 loopback
        if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
        if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
        if (a === 192 && b === 168) return true; // 192.168.0.0/16
        if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
        if (a >= 224) return true; // Multicast & reserved
        return false;
    }

    // IPv6 checks: loopback (::1), unspecified (::), IPv4-mapped, ULA (fc00::/7), link-local (fe80::/10)
    if (ip === '::1' || ip === '::') return true;
    if (ip.startsWith('::ffff:')) {
        return isPrivateOrReservedIp(ip.slice(7));
    }
    if (/^(fc|fd|fe[89ab]|ff)/i.test(ip)) return true;
    return false;
};

const isValidHostname = (value) => {
    const host = String(value || '')
        .trim()
        .replace(/\.$/, '');
    if (!host || host.length > 253) return false;
    if (/^https?:\/\//i.test(host) || host.includes('/') || host.includes(':')) return false;
    const labels = host.split('.');
    if (labels.length < 2) return false;
    if (labels[labels.length - 1].length < 2) return false;
    return labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
};

const isLegacyVercelTarget = (value) => VERCEL_LEGACY_TARGETS.has(normalizeTarget(value));

const safeDecodeUriParam = (raw) => {
    try {
        return { ok: true, value: decodeURIComponent(String(raw || '')) };
    } catch {
        return { ok: false, value: '' };
    }
};

const getClientIp = (req) => {
    const forwarded = req.headers?.['x-forwarded-for'];
    let ip = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (!ip) ip = req.headers?.['cf-connecting-ip'] || req.socket?.remoteAddress || req.ip || '';
    ip = String(ip).split(',')[0].trim().replace(/^::ffff:/i, '');
    return ip || 'unknown';
};

const validateCreatePayload = (body) => {
    const input = body && typeof body === 'object' ? body : {};
    const subdomain = normalizeName(input.subdomain);
    const requestedDomain = normalizeName(input.domain || PUBLIC_DOMAIN);
    const recordType = String(input.recordType || '').trim().toUpperCase();
    const target = String(input.target || '').trim();
    const captchaToken = typeof input.captchaToken === 'string' ? input.captchaToken : '';
    const captchaAnswer = input.captchaAnswer;
    const cfToken = typeof input.cfToken === 'string' ? input.cfToken : '';

    if (!subdomain || !recordType || !target) {
        return { ok: false, status: 400, message: 'Semua data wajib diisi.' };
    }
    if (requestedDomain !== PUBLIC_DOMAIN) {
        return { ok: false, status: 400, message: `Hanya subdomain ${PUBLIC_DOMAIN} yang didukung.` };
    }
    if (subdomain.length > 30 || !SUBDOMAIN_REGEX.test(subdomain)) {
        return {
            ok: false,
            status: 400,
            message: 'Nama subdomain tidak valid. Gunakan huruf kecil, angka, atau strip (-), maksimal 30 karakter, dan tidak diawali/diakhiri strip.'
        };
    }
    if (RESERVED_SUBDOMAINS.has(subdomain)) {
        return {
            ok: false,
            status: 400,
            message: `Nama "${subdomain}" dipakai sistem PublicFree (contoh: admin, login, api, owner, www, mail). Pilih nama lain.`
        };
    }
    if (recordType !== 'A' && recordType !== 'CNAME') {
        return { ok: false, status: 400, message: 'Tipe record harus A atau CNAME.' };
    }
    if (recordType === 'A') {
        if (!isValidIpv4(target)) {
            return {
                ok: false,
                status: 400,
                message: 'Target untuk A Record harus berupa alamat IPv4 yang valid, contoh: 103.123.45.67'
            };
        }
        if (isPrivateOrReservedIp(target)) {
            return {
                ok: false,
                status: 400,
                message: 'Alamat IP privat atau lokal (127.x, 10.x, 192.168.x, 169.254.x) tidak dapat digunakan. Gunakan IP publik VPS.'
            };
        }
    }
    if (recordType === 'CNAME') {
        const cleanHost = normalizeTarget(target);
        if (!isValidHostname(cleanHost)) {
            return {
                ok: false,
                status: 400,
                message: 'Target untuk CNAME harus berupa hostname yang valid tanpa http://, contoh: a1b2c3d4.vercel-dns-017.com'
            };
        }
        if (cleanHost === `${subdomain}.${PUBLIC_DOMAIN}`) {
            return {
                ok: false,
                status: 400,
                message: 'Target CNAME tidak boleh mengarah ke subdomain itu sendiri.'
            };
        }
    }

    return {
        ok: true,
        data: {
            subdomain,
            fqdn: `${subdomain}.${PUBLIC_DOMAIN}`,
            recordType,
            target: recordType === 'CNAME' ? normalizeTarget(target) : target,
            captchaToken,
            captchaAnswer,
            cfToken
        }
    };
};

module.exports = {
    SUBDOMAIN_REGEX,
    normalizeName,
    normalizeTarget,
    isValidIpv4,
    isPrivateOrReservedIp,
    isValidHostname,
    isLegacyVercelTarget,
    safeDecodeUriParam,
    getClientIp,
    validateCreatePayload
};
