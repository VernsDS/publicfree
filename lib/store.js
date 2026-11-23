const { MAX_SUBDOMAINS, isLocalPreviewMode, hasCloudflareConfig } = require('./config');
const { connectDB, withDB, isNetworkUnreachableError, User, DailyStat, Meta } = require('./db');
const { findDnsRecord } = require('./cloudflare');
const { normalizeName } = require('./validators');

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const SYNC_TTL_MS = 30 * 1000;
const lastSyncAt = new Map();

let statsBackfillDone = false;
let statsCache = { at: 0, value: { today: 0, month: 0, total: 0 } };
let offlineFallbackLatched = false;

// Local in-memory store used strictly when running locally without reachable MongoDB Atlas
const previewUsers = new Map();
const previewStats = { today: 14, month: 286, total: 1492 };

const useLocalStore = () => isLocalPreviewMode() || (!process.env.VERCEL && offlineFallbackLatched);

const runWithOfflineFallback = async (dbFn, localFn) => {
    if (useLocalStore()) return localFn();
    try {
        return await dbFn();
    } catch (error) {
        if (!process.env.VERCEL && isNetworkUnreachableError(error)) {
            if (!offlineFallbackLatched) {
                offlineFallbackLatched = true;
                console.warn('MongoDB Atlas tidak terjangkau secara lokal; beralih ke mode pratinjau in-memory.');
            }
            return localFn();
        }
        throw error;
    }
};

const wibDayKey = (date) =>
    new Date((date ? date.getTime() : Date.now()) + WIB_OFFSET_MS).toISOString().slice(0, 10);

const listSubdomains = (user) => {
    if (!user) return [];
    const items = [];
    const seen = new Set();

    const push = (name, type, target, createdAt, cloudflareId) => {
        const key = normalizeName(name);
        if (!key || seen.has(key)) return;
        seen.add(key);
        items.push({
            name: String(name),
            type: type || 'A',
            target: target || '',
            cloudflareId: cloudflareId || null,
            createdAt: createdAt || null
        });
    };

    (user.records || []).forEach((record) =>
        push(record.name, record.type, record.target, record.createdAt, record.cloudflareId)
    );
    (user.subdomains || []).forEach((name) => push(name, 'A', '', null, null));

    return items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
};

const getPreviewUser = (ip) => {
    if (!previewUsers.has(ip)) {
        previewUsers.set(ip, { ipAddress: ip, usedQuota: 0, subdomains: [], records: [] });
    }
    return previewUsers.get(ip);
};

const ensureStatsBackfill = async () => {
    const claimed = await Meta.findOneAndUpdate(
        { key: 'stats-backfill-v1' },
        { $setOnInsert: { at: new Date() } },
        { upsert: true, new: false }
    ).lean();

    if (claimed) return;

    const rows = await User.aggregate([
        { $unwind: '$records' },
        { $match: { 'records.createdAt': { $type: 'date' } } },
        {
            $group: {
                _id: {
                    $dateToString: {
                        format: '%Y-%m-%d',
                        date: '$records.createdAt',
                        timezone: 'Asia/Jakarta'
                    }
                },
                count: { $sum: 1 }
            }
        }
    ]);

    for (const row of rows) {
        if (!row._id) continue;
        await DailyStat.updateOne({ date: row._id }, { $inc: { count: row.count } }, { upsert: true });
    }
};

const getStats = async () =>
    runWithOfflineFallback(
        async () => {
            if (Date.now() - statsCache.at < 4000) return statsCache.value;

            await connectDB();

            if (!statsBackfillDone) {
                try {
                    await ensureStatsBackfill();
                    statsBackfillDone = true;
                } catch (error) {
                    console.error('Backfill statistik gagal:', error.message);
                }
            }

            const todayKey = wibDayKey();
            const monthPrefix = todayKey.slice(0, 7);

            const rows = await DailyStat.aggregate([
                {
                    $group: {
                        _id: null,
                        today: { $sum: { $cond: [{ $eq: ['$date', todayKey] }, '$count', 0] } },
                        month: {
                            $sum: {
                                $cond: [
                                    { $regexMatch: { input: '$date', regex: `^${monthPrefix}` } },
                                    '$count',
                                    0
                                ]
                            }
                        },
                        total: { $sum: '$count' }
                    }
                }
            ]);

            const row = rows[0] || { today: 0, month: 0, total: 0 };
            const value = {
                today: row.today || 0,
                month: row.month || 0,
                total: row.total || 0
            };
            statsCache = { at: Date.now(), value };
            return value;
        },
        () => ({ ...previewStats })
    );

const recordCreateStat = async () =>
    runWithOfflineFallback(
        async () => {
            await connectDB();
            await DailyStat.updateOne({ date: wibDayKey() }, { $inc: { count: 1 } }, { upsert: true });
            statsCache.at = 0;
        },
        () => {
            previewStats.today += 1;
            previewStats.month += 1;
            previewStats.total += 1;
        }
    );

const findUserByIp = async (ip) =>
    runWithOfflineFallback(
        () => withDB(() => User.findOne({ ipAddress: ip }).lean()),
        () => getPreviewUser(ip)
    );

const reserveQuota = async (ip) =>
    runWithOfflineFallback(
        async () => {
            await connectDB();

            let user = await User.findOneAndUpdate(
                { ipAddress: ip, usedQuota: { $lt: MAX_SUBDOMAINS } },
                { $inc: { usedQuota: 1 } },
                { new: true }
            );
            if (user) return user;

            try {
                return await User.create({ ipAddress: ip, usedQuota: 1, subdomains: [], records: [] });
            } catch (error) {
                if (error?.code === 11000) {
                    user = await User.findOneAndUpdate(
                        { ipAddress: ip, usedQuota: { $lt: MAX_SUBDOMAINS } },
                        { $inc: { usedQuota: 1 } },
                        { new: true }
                    );
                    return user || null;
                }
                throw error;
            }
        },
        () => {
            const user = getPreviewUser(ip);
            if (user.usedQuota >= MAX_SUBDOMAINS) return null;
            user.usedQuota += 1;
            return { ...user };
        }
    );

const rollbackQuota = async (ip) => {
    if (useLocalStore()) {
        const user = getPreviewUser(ip);
        user.usedQuota = Math.max(0, user.usedQuota - 1);
        return;
    }

    try {
        await User.updateOne({ ipAddress: ip, usedQuota: { $gt: 0 } }, { $inc: { usedQuota: -1 } });
    } catch (error) {
        console.error('Gagal mengembalikan kuota:', error.message);
    }
};

const persistRecord = async (ip, record) =>
    runWithOfflineFallback(
        async () => {
            await connectDB();
            await User.updateOne(
                { ipAddress: ip },
                {
                    $push: {
                        records: record,
                        subdomains: record.name
                    }
                }
            );
        },
        () => {
            const user = getPreviewUser(ip);
            user.records.unshift(record);
            user.subdomains.unshift(record.name);
        }
    );

const removeOwnedRecord = async (ip, fqdn) =>
    runWithOfflineFallback(
        async () => {
            await connectDB();
            const updated = await User.findOneAndUpdate(
                { ipAddress: ip },
                { $pull: { records: { name: fqdn }, subdomains: fqdn } },
                { new: true }
            );
            const remainingCount = listSubdomains(updated).length;
            await User.updateOne({ ipAddress: ip }, { $set: { usedQuota: remainingCount } });
            return remainingCount;
        },
        () => {
            const user = getPreviewUser(ip);
            user.records = user.records.filter((r) => normalizeName(r.name) !== fqdn);
            user.subdomains = user.subdomains.filter((s) => normalizeName(s) !== fqdn);
            user.usedQuota = user.records.length;
            return user.usedQuota;
        }
    );

const syncUserRecords = async (ip, options) => {
    const force = Boolean(options && options.force);
    const last = lastSyncAt.get(ip) || 0;
    if (!force && Date.now() - last < SYNC_TTL_MS) return { removed: 0, skipped: true };
    lastSyncAt.set(ip, Date.now());

    if (useLocalStore() || !hasCloudflareConfig()) {
        return { removed: 0, skipped: true };
    }

    let user;
    try {
        user = await withDB(() => User.findOne({ ipAddress: ip }).lean());
    } catch (error) {
        if (!process.env.VERCEL && isNetworkUnreachableError(error)) {
            offlineFallbackLatched = true;
            return { removed: 0, skipped: true };
        }
        throw error;
    }

    if (!user) return { removed: 0 };

    const entries = listSubdomains(user);
    if (!entries.length) return { removed: 0 };

    const checked = await Promise.all(
        entries.slice(0, 10).map(async (entry) => ({ entry, cf: await findDnsRecord(entry.name) }))
    );

    const records = [];
    let removed = 0;
    let changed = false;

    for (const { entry, cf } of checked) {
        if (!cf) {
            removed += 1;
            changed = true;
            continue;
        }

        const next = {
            name: entry.name,
            type: cf.type || entry.type,
            target: cf.content || entry.target,
            cloudflareId: cf.id || entry.cloudflareId || null,
            createdAt: entry.createdAt || (cf.created_on ? new Date(cf.created_on) : new Date())
        };

        if (
            entry.type !== next.type ||
            entry.target !== next.target ||
            entry.cloudflareId !== next.cloudflareId ||
            !entry.createdAt
        ) {
            changed = true;
        }

        records.push(next);
    }

    if (changed) {
        await User.updateOne(
            { ipAddress: ip },
            {
                $set: {
                    records,
                    subdomains: records.map((r) => r.name),
                    usedQuota: records.length
                }
            }
        );
    }

    return { removed, skipped: false };
};

const loadOwnedData = async (ip) => {
    const user = await findUserByIp(ip);
    const subdomains = listSubdomains(user);
    const used = Math.max(0, Number(user?.usedQuota) || 0);

    let stats = { today: 0, month: 0, total: 0 };
    try {
        stats = await getStats();
    } catch (error) {
        console.error('Gagal menghitung statistik:', error.message);
    }

    return {
        used,
        limit: MAX_SUBDOMAINS,
        remaining: Math.max(0, MAX_SUBDOMAINS - used),
        subdomains,
        today: stats.today,
        month: stats.month,
        total: stats.total
    };
};

module.exports = {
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
};
