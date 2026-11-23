const { getClientIp } = require('./validators');

const rateBuckets = new Map();
const MAX_BUCKETS = 5000;

const pruneExpiredBuckets = (now) => {
    for (const [key, entry] of rateBuckets.entries()) {
        if (now > entry.expiresAt) {
            rateBuckets.delete(key);
        }
    }
};

const rateLimit = (name, windowMs, max) => (req, res, next) => {
    const ip = getClientIp(req);
    const bucketKey = `${name}:${ip}`;
    const now = Date.now();

    if (rateBuckets.size >= MAX_BUCKETS) {
        pruneExpiredBuckets(now);
        if (rateBuckets.size >= MAX_BUCKETS) {
            // Drop oldest entry only if still over capacity
            const oldestKey = rateBuckets.keys().next().value;
            if (oldestKey) rateBuckets.delete(oldestKey);
        }
    }

    let bucket = rateBuckets.get(bucketKey);
    if (!bucket || now >= bucket.expiresAt) {
        bucket = { start: now, expiresAt: now + windowMs, count: 0 };
        rateBuckets.set(bucketKey, bucket);
    }

    bucket.count += 1;

    if (bucket.count > max) {
        const retry = Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000));
        res.set('Retry-After', String(retry));
        return res.status(429).json({
            success: false,
            message: `Terlalu banyak permintaan. Coba lagi dalam ${retry} detik.`
        });
    }

    return next();
};

module.exports = { rateLimit };
