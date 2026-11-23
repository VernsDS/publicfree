const axios = require('axios');
const { CF_API_BASE, TURNSTILE_VERIFY_URL } = require('./config');

const getCfConfig = () => {
    const zoneId = process.env.CF_ZONE_PUBLICFREE;
    const token = process.env.CF_API_TOKEN;
    if (!zoneId || !token) {
        throw new Error('Konfigurasi Cloudflare (CF_API_TOKEN / CF_ZONE_PUBLICFREE) belum lengkap di server');
    }
    return { zoneId, token };
};

const verifyTurnstile = async (token, ip) => {
    if (!process.env.TURNSTILE_SECRET_KEY) {
        throw new Error('TURNSTILE_SECRET_KEY belum diatur di server');
    }
    const form = new URLSearchParams();
    form.append('secret', process.env.TURNSTILE_SECRET_KEY);
    form.append('response', token);
    if (ip && ip !== 'unknown') form.append('remoteip', ip);

    const { data } = await axios.post(TURNSTILE_VERIFY_URL, form.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000
    });
    return data;
};

const createDnsRecord = async ({ type, name, content }) => {
    const { zoneId, token } = getCfConfig();
    const { data } = await axios.post(
        `${CF_API_BASE}/zones/${zoneId}/dns_records`,
        { type, name, content, ttl: 1, proxied: false },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            timeout: 15000
        }
    );

    if (!data || data.success !== true) {
        const first = data?.errors?.[0];
        const error = new Error(first?.message || 'Cloudflare menolak permintaan pembuatan record');
        error.cfErrors = data?.errors;
        throw error;
    }
    return data.result;
};

const findDnsRecord = async (name) => {
    const zoneId = process.env.CF_ZONE_PUBLICFREE;
    const token = process.env.CF_API_TOKEN;
    if (!zoneId || !token) return null;

    const { data } = await axios.get(`${CF_API_BASE}/zones/${zoneId}/dns_records`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { name, per_page: 1 },
        timeout: 15000
    });

    if (!data || data.success !== true) {
        throw new Error('Cloudflare menolak permintaan daftar DNS');
    }
    return data.result?.[0] || null;
};

const deleteDnsRecord = async ({ id, name }) => {
    const { zoneId, token } = getCfConfig();
    let recordId = id || null;

    if (!recordId) {
        const found = await findDnsRecord(name);
        recordId = found?.id || null;
        if (!recordId) return { deleted: false, missing: true };
    }

    try {
        await axios.delete(`${CF_API_BASE}/zones/${zoneId}/dns_records/${recordId}`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000
        });
        return { deleted: true };
    } catch (error) {
        const code = error.response?.data?.errors?.[0]?.code;
        if (error.response?.status === 404 || code === 81044 || code === 81057) {
            return { deleted: false, missing: true };
        }
        throw error;
    }
};

const checkZoneHealth = async () => {
    const zoneId = process.env.CF_ZONE_PUBLICFREE;
    const token = process.env.CF_API_TOKEN;
    if (!zoneId || !token) return 'not_configured';

    try {
        const { data } = await axios.get(`${CF_API_BASE}/zones/${zoneId}`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 8000
        });
        return data?.success ? 'ok' : 'rejected';
    } catch (error) {
        console.error('Health check Cloudflare:', error.response?.status || error.message);
        return error.response?.status === 403 || error.response?.status === 401
            ? 'invalid_token'
            : 'unreachable';
    }
};

const describeCloudflareError = (error) => {
    const errors = error?.response?.data?.errors || error?.cfErrors;
    if (Array.isArray(errors) && errors.length > 0) {
        const first = errors[0];
        let hint = '';
        if ([9109, 9106, 10000, 1000, 6003].includes(first.code)) {
            hint = ' Token API Cloudflare tidak valid atau tidak punya izin "Zone.DNS: Edit".';
        } else if ([81057, 81058].includes(first.code)) {
            hint = ' Record dengan nama tersebut sudah ada di Cloudflare.';
        }
        return `Cloudflare (${first.code}): ${first.message}.${hint}`;
    }
    if (error?.code === 'ECONNABORTED') {
        return 'Cloudflare tidak merespons (timeout). Coba lagi beberapa saat.';
    }
    return null;
};

const publicErrorMessage = (error) => {
    const cfMessage = describeCloudflareError(error);
    if (cfMessage) return cfMessage;
    if (error?.message && error.message.startsWith('Konfigurasi Cloudflare')) return error.message;
    return 'Terjadi gangguan pada server backend. Coba lagi beberapa saat.';
};

module.exports = {
    verifyTurnstile,
    createDnsRecord,
    findDnsRecord,
    deleteDnsRecord,
    checkZoneHealth,
    describeCloudflareError,
    publicErrorMessage
};
