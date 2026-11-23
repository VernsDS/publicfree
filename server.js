require('dotenv').config();

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const helmet = require('helmet');

const {
    PUBLIC_DOMAIN,
    MAX_SUBDOMAINS,
    RESERVED_SUBDOMAINS,
    isLocalPreviewMode,
    hasCloudflareConfig
} = require('./lib/config');
const {
    normalizeName,
    isLegacyVercelTarget,
    safeDecodeUriParam,
    getClientIp,
    validateCreatePayload
} = require('./lib/validators');
const { createChallenge, verifyChallenge } = require('./lib/captcha');
const { rateLimit } = require('./lib/rateLimit');
const {
    mongoose,
    connectDB,
    classifyDbError,
    sanitizeDbMessage,
    DB_ERROR_HINTS
} = require('./lib/db');
const {
    verifyTurnstile,
    createDnsRecord,
    deleteDnsRecord,
    checkZoneHealth,
    describeCloudflareError,
    publicErrorMessage
} = require('./lib/cloudflare');
const { checkDomainRecord } = require('./lib/domainCheck');
const {
    useLocalStore,
    listSubdomains,
    getStats,
    recordCreateStat,
    findUserByIp,
    reserveQuota,
    rollbackQuota,
    persistRecord,
    removeOwnedRecord,
    syncUserRecords,
    loadOwnedData
} = require('./lib/store');

const app = express();
const DIST_DIR = path.join(__dirname, 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const ROOT_INDEX = path.join(__dirname, 'index.html');

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '16kb' }));
app.use(
    helmet({
        contentSecurityPolicy: false,
        frameguard: false,
        crossOriginEmbedderPolicy: false
    })
);

const noStore = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
};

app.use('/api', noStore);

// 1. Human math challenge
app.get('/api/captcha', rateLimit('captcha', 10 * 60 * 1000, 40), (req, res) => {
    const challenge = createChallenge();
    return res.json({
        success: true,
        question: challenge.question,
        token: challenge.token
    });
});

// 2. Public platform stats (today / month / total)
app.get('/api/stats', async (req, res) => {
    try {
        const stats = await getStats();
        return res.json({ success: true, ...stats });
    } catch (error) {
        console.error('Error API Stats:', error.message);
        return res.status(503).json({
            success: false,
            today: 0,
            month: 0,
            total: 0,
            message: 'Statistik belum bisa dimuat.'
        });
    }
});

// 3. Manual sync with Cloudflare DNS
app.post('/api/sync', rateLimit('sync', 5 * 60 * 1000, 20), async (req, res) => {
    const ip = getClientIp(req);
    try {
        const result = await syncUserRecords(ip, { force: true });
        const data = await loadOwnedData(ip);
        return res.json({
            success: true,
            removed: result.removed || 0,
            message: result.removed
                ? `${result.removed} subdomain yang sudah tidak ada di Cloudflare dihapus dari daftar.`
                : 'Semua subdomain sudah sinkron dengan Cloudflare.',
            ...data
        });
    } catch (error) {
        console.error('Error API Sync:', error.message);
        return res.status(502).json({
            success: false,
            message: 'Gagal sinkronisasi dengan Cloudflare. Coba lagi beberapa saat.'
        });
    }
});

// 4. Quota & reserved names status
app.get('/api/status', async (req, res) => {
    const ip = getClientIp(req);
    try {
        await syncUserRecords(ip).catch((error) =>
            console.error('Sync otomatis gagal:', error.message)
        );
        const data = await loadOwnedData(ip);
        return res.json({
            success: true,
            domain: PUBLIC_DOMAIN,
            turnstileEnabled: Boolean(process.env.TURNSTILE_SECRET_KEY) && !useLocalStore(),
            reserved: Array.from(RESERVED_SUBDOMAINS),
            ...data
        });
    } catch (error) {
        console.error('Error API Status:', error.message);
        return res.status(503).json({
            success: false,
            used: 0,
            limit: MAX_SUBDOMAINS,
            message: 'Database sedang tidak bisa diakses. Coba muat ulang beberapa saat lagi.'
        });
    }
});

// 5. Subdomain list for current IP
app.get('/api/subdomains', async (req, res) => {
    const ip = getClientIp(req);
    try {
        await syncUserRecords(ip).catch((error) =>
            console.error('Sync otomatis gagal:', error.message)
        );
        const data = await loadOwnedData(ip);
        return res.json({ success: true, ...data });
    } catch (error) {
        console.error('Error API Subdomains:', error.message);
        return res.status(503).json({
            success: false,
            limit: MAX_SUBDOMAINS,
            subdomains: [],
            message: 'Database sedang tidak bisa diakses. Coba lagi beberapa saat.'
        });
    }
});

// 6. Delete owned subdomain
app.delete('/api/subdomains/:name', rateLimit('delete', 10 * 60 * 1000, 20), async (req, res) => {
    const ip = getClientIp(req);
    const decoded = safeDecodeUriParam(req.params.name);
    if (!decoded.ok) {
        return res.status(400).json({ success: false, message: 'Nama subdomain tidak valid.' });
    }

    const requested = normalizeName(decoded.value);
    if (!requested) {
        return res.status(400).json({ success: false, message: 'Nama subdomain tidak valid.' });
    }

    const fqdn = requested.includes('.') ? requested : `${requested}.${PUBLIC_DOMAIN}`;

    let user;
    try {
        user = await findUserByIp(ip);
    } catch (error) {
        console.error('Error database saat hapus:', error.message);
        return res.status(503).json({
            success: false,
            message: 'Database sedang tidak bisa diakses. Coba lagi beberapa saat.'
        });
    }

    if (!user) {
        return res.status(404).json({
            success: false,
            message: 'Belum ada subdomain yang tercatat untuk IP ini.'
        });
    }

    const owned = listSubdomains(user).find((item) => normalizeName(item.name) === fqdn);
    if (!owned) {
        return res.status(404).json({
            success: false,
            message: `${fqdn} bukan milik IP Address ini.`
        });
    }

    try {
        let cfResult = { deleted: true, missing: false };
        if (!useLocalStore() && (hasCloudflareConfig() || !isLocalPreviewMode())) {
            cfResult = await deleteDnsRecord({
                id: owned.cloudflareId || null,
                name: fqdn,
                type: owned.type
            });
        }

        const nextQuota = await removeOwnedRecord(ip, fqdn);

        return res.json({
            success: true,
            message: cfResult.missing
                ? `${fqdn} dihapus dari daftar (record DNS sudah tidak ada di Cloudflare).`
                : `${fqdn} berhasil dihapus dari Cloudflare.`,
            removed: fqdn,
            used: nextQuota,
            limit: MAX_SUBDOMAINS,
            remaining: Math.max(0, MAX_SUBDOMAINS - nextQuota)
        });
    } catch (error) {
        const message = describeCloudflareError(error) || publicErrorMessage(error);
        console.error('Error API Delete:', error.message);
        return res.status(502).json({ success: false, message });
    }
});

// 7. Diagnose DNS + HTTPS status for an owned subdomain
app.get('/api/subdomains/:name/check', rateLimit('check', 5 * 60 * 1000, 60), async (req, res) => {
    const ip = getClientIp(req);
    const decoded = safeDecodeUriParam(req.params.name);
    if (!decoded.ok) {
        return res.status(400).json({ success: false, message: 'Nama subdomain tidak valid.' });
    }

    const requested = normalizeName(decoded.value);
    if (!requested) {
        return res.status(400).json({ success: false, message: 'Nama subdomain tidak valid.' });
    }

    const fqdn = requested.includes('.') ? requested : `${requested}.${PUBLIC_DOMAIN}`;

    let user;
    try {
        user = await findUserByIp(ip);
    } catch (error) {
        console.error('Error database saat cek domain:', error.message);
        return res.status(503).json({
            success: false,
            message: 'Database sedang tidak bisa diakses. Coba lagi beberapa saat.'
        });
    }

    const owned = user
        ? listSubdomains(user).find((item) => normalizeName(item.name) === fqdn)
        : null;

    if (!owned) {
        return res.status(404).json({
            success: false,
            message: `${fqdn} bukan milik IP Address ini.`
        });
    }

    try {
        if (useLocalStore()) {
            const isCname = String(owned.type || 'A').toUpperCase() === 'CNAME';
            return res.json({
                success: true,
                check: {
                    name: fqdn,
                    type: owned.type || 'A',
                    target: owned.target || '',
                    dns: {
                        cname: isCname ? owned.target : null,
                        addresses: isCname ? [] : [owned.target]
                    },
                    http: { status: 200, server: isCname ? 'Vercel' : 'nginx', certificate: null },
                    status: 'active',
                    title: 'Terdaftar di DNS',
                    message: `${fqdn} telah dicatat ke target ${owned.target} (${owned.type}).`,
                    hint: '',
                    checkedAt: new Date().toISOString()
                }
            });
        }
        const check = await checkDomainRecord(owned);
        return res.json({ success: true, check });
    } catch (error) {
        console.error('Error cek domain:', error.message);
        return res.status(502).json({
            success: false,
            message: 'Gagal memeriksa domain. Coba lagi beberapa saat.'
        });
    }
});

// 8. Provision a new subdomain
app.post('/api/create', rateLimit('create', 10 * 60 * 1000, 8), async (req, res) => {
    const ip = getClientIp(req);
    const validation = validateCreatePayload(req.body);

    if (!validation.ok) {
        return res.status(validation.status).json({
            success: false,
            message: validation.message
        });
    }

    const { fqdn, recordType, target, captchaToken, captchaAnswer, cfToken } = validation.data;

    // Human math verification
    if (!captchaToken) {
        return res.status(400).json({
            success: false,
            message: 'Soal verifikasi belum dimuat. Muat ulang halaman lalu coba lagi.'
        });
    }

    const human = verifyChallenge(captchaToken, captchaAnswer);
    if (!human.ok) {
        return res.status(403).json({
            success: false,
            message:
                human.reason === 'expired'
                    ? 'Soal verifikasi sudah kedaluwarsa. Klik "Ganti soal" lalu jawab lagi.'
                    : 'Jawaban verifikasi salah. Silakan jawab soal yang baru.'
        });
    }

    // Cloudflare Turnstile verification (enforced whenever secret is configured & online)
    if (process.env.TURNSTILE_SECRET_KEY && !useLocalStore()) {
        if (!cfToken) {
            return res.status(400).json({
                success: false,
                message: 'Verifikasi Cloudflare wajib diselesaikan. Muat ulang halaman lalu coba lagi.'
            });
        }

        let turnstile;
        try {
            turnstile = await verifyTurnstile(cfToken, ip);
        } catch (error) {
            console.error('Error verifikasi Turnstile:', error.message);
            return res.status(502).json({
                success: false,
                message: 'Tidak bisa memverifikasi captcha ke Cloudflare. Coba lagi.'
            });
        }

        if (!turnstile?.success) {
            return res.status(403).json({
                success: false,
                message: 'Verifikasi Cloudflare gagal atau kedaluwarsa. Selesaikan captcha lalu coba lagi.'
            });
        }
    }

    // Reserve per-IP quota atomically
    let reserved;
    try {
        const before = await findUserByIp(ip);
        if (listSubdomains(before).some((item) => normalizeName(item.name) === fqdn)) {
            return res.status(409).json({
                success: false,
                message: `${fqdn} sudah pernah kamu buat dari IP ini.`
            });
        }
        reserved = await reserveQuota(ip);
    } catch (error) {
        console.error('Error database saat cek kuota:', error.message);
        return res.status(503).json({
            success: false,
            message: 'Database sedang tidak bisa diakses. Coba lagi beberapa saat.'
        });
    }

    if (!reserved) {
        return res.status(403).json({
            success: false,
            message: `Limit Tercapai: 1 IP Address hanya mendapat ${MAX_SUBDOMAINS}x kuota subdomain.`
        });
    }

    // Create DNS record in Cloudflare (or preview record locally when offline / unconfigured)
    let created;
    try {
        if (!useLocalStore() && (hasCloudflareConfig() || !isLocalPreviewMode())) {
            created = await createDnsRecord({ type: recordType, name: fqdn, content: target });
        } else {
            created = { id: `local-${Date.now()}` };
        }
    } catch (error) {
        await rollbackQuota(ip);
        const message = describeCloudflareError(error) || publicErrorMessage(error);
        console.error('Error API Create (Cloudflare):', error.message);
        return res.status(400).json({ success: false, message });
    }

    const record = {
        name: fqdn,
        type: recordType,
        target,
        cloudflareId: created?.id || null,
        createdAt: new Date()
    };

    try {
        await persistRecord(ip, record);
    } catch (error) {
        console.error('DNS dibuat tapi gagal menyimpan daftar subdomain:', error.message);
    }

    await recordCreateStat();

    const warning =
        recordType === 'CNAME' && isLegacyVercelTarget(target)
            ? 'Catatan: cname.vercel-dns.com adalah target CNAME lama. Vercel sekarang memberi nilai unik per project (contoh: xxxx.vercel-dns-017.com) di Project → Settings → Domains.'
            : null;

    return res.json({
        success: true,
        message: `${fqdn} berhasil dibuat dan terdaftar di DNS!`,
        subdomain: record,
        warning,
        used: reserved.usedQuota,
        limit: MAX_SUBDOMAINS,
        remaining: Math.max(0, MAX_SUBDOMAINS - reserved.usedQuota),
        cloudflareId: created?.id || null
    });
});

// 9. Health & diagnostics (never exposes secrets)
app.get('/api/health', async (req, res) => {
    const config = {
        mongodb: Boolean(process.env.MONGODB_URI),
        cloudflareToken: Boolean(process.env.CF_API_TOKEN),
        cloudflareZone: Boolean(process.env.CF_ZONE_PUBLICFREE),
        turnstileSecret: Boolean(process.env.TURNSTILE_SECRET_KEY)
    };

    let database = 'disconnected';
    let databaseError = null;
    let databaseHint = null;
    let databaseErrorName = null;
    let databaseErrorDetail = null;

    if (isLocalPreviewMode()) {
        database = 'local_preview';
    } else {
        try {
            await connectDB();
            database = mongoose.connection.readyState === 1 ? 'connected' : 'connecting';
        } catch (error) {
            database = 'error';
            databaseError = classifyDbError(error);
            databaseHint = DB_ERROR_HINTS[databaseError];
            databaseErrorName = String(error?.name || 'Error');
            databaseErrorDetail = sanitizeDbMessage(error?.message);
        }
    }

    const cloudflare = await checkZoneHealth();

    return res.json({
        success: true,
        domain: PUBLIC_DOMAIN,
        quotaPerIp: MAX_SUBDOMAINS,
        config,
        database,
        databaseError,
        databaseHint,
        databaseErrorName,
        databaseErrorDetail,
        cloudflare,
        region: process.env.VERCEL_REGION || null,
        node: process.version
    });
});

// Unknown /api routes return JSON 404
app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan.' });
});

// Static frontend assets (compiled Vite bundle in dist/)
if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR, { maxAge: '7d', index: false }));
}

app.get('*', (req, res) => {
    const entry = fs.existsSync(DIST_INDEX) ? DIST_INDEX : ROOT_INDEX;
    res.sendFile(entry);
});

// Global error handler
app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') {
        return res.status(400).json({ success: false, message: 'Format request tidak valid.' });
    }
    console.error('Unhandled error:', err?.message || err);
    if (req.path.startsWith('/api')) {
        return res.status(500).json({
            success: false,
            message: 'Terjadi gangguan pada server backend.'
        });
    }
    return next(err);
});

if (!process.env.VERCEL) {
    const PORT = Number(process.env.PORT) || 3000;
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`FreeSubdomain aktif di http://localhost:${PORT}`);
    });
}

module.exports = app;
