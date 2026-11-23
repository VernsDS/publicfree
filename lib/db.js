const dns = require('dns');
const mongoose = require('mongoose');

try {
    dns.setDefaultResultOrder('ipv4first');
} catch (error) {
    console.warn('dns.setDefaultResultOrder tidak didukung:', error.message);
}

const MONGO_OPTIONS = {
    serverSelectionTimeoutMS: 6000,
    connectTimeoutMS: 6000,
    socketTimeoutMS: 30000,
    maxIdleTimeMS: 60000,
    maxPoolSize: 5,
    minPoolSize: 0,
    family: 4,
    bufferCommands: false,
    retryWrites: true,
    retryReads: true
};

let connectPromise = null;

function waitForConnection(timeoutMs = 6000) {
    return new Promise((resolve, reject) => {
        const conn = mongoose.connection;
        if (conn.readyState === 1) return resolve();

        const timer = setTimeout(() => {
            cleanup();
            reject(new Error('Timeout menunggu koneksi MongoDB'));
        }, timeoutMs);

        const onConnected = () => {
            cleanup();
            resolve();
        };
        const onError = (err) => {
            cleanup();
            reject(err);
        };

        function cleanup() {
            clearTimeout(timer);
            conn.removeListener('connected', onConnected);
            conn.removeListener('error', onError);
        }

        conn.once('connected', onConnected);
        conn.once('error', onError);
    });
}

function connectDB() {
    if (mongoose.connection.readyState === 1) return Promise.resolve();

    const uri = process.env.MONGODB_URI;
    if (!uri) {
        const error = new Error('MONGODB_URI belum diatur di server');
        error.code = 'MONGODB_URI_MISSING';
        return Promise.reject(error);
    }

    if (mongoose.connection.readyState === 2) {
        return connectPromise || waitForConnection();
    }

    if (!connectPromise) {
        connectPromise = mongoose
            .connect(uri, MONGO_OPTIONS)
            .then(() => {
                console.log('Terhubung ke Database MongoDB.');
            })
            .catch((err) => {
                console.error('Koneksi MongoDB gagal:', err.name, '-', err.message);
                throw err;
            })
            .finally(() => {
                connectPromise = null;
            });
    }
    return connectPromise;
}

mongoose.connection.on('error', (err) => {
    console.error('MongoDB connection error:', err.message);
});

['disconnected', 'close'].forEach((event) => {
    mongoose.connection.on(event, () => {
        connectPromise = null;
        if (event === 'disconnected') {
            console.warn('Koneksi MongoDB terputus. Akan menyambung ulang saat ada request.');
        }
    });
});

const TRANSIENT_DB_ERROR =
    /MongoNotConnectedError|Client must be connected|buffering timed out|topology is closed|connection .* closed/i;

const withDB = async (operation) => {
    try {
        await connectDB();
        return await operation();
    } catch (error) {
        if (!TRANSIENT_DB_ERROR.test(`${error?.name || ''} ${error?.message || ''}`)) {
            throw error;
        }
        connectPromise = null;
        await connectDB();
        return operation();
    }
};

const classifyDbError = (error) => {
    if (!error) return 'UNKNOWN';
    if (error.code === 'MONGODB_URI_MISSING') return 'MONGODB_URI_MISSING';

    const name = String(error.name || '');
    const message = String(error.message || '');
    const combined = `${name} ${message}`;

    if (name === 'MongoParseError' || /URI malformed|Invalid scheme|MONGODB_URI/i.test(message)) {
        return 'INVALID_URI';
    }
    if (/ENOTFOUND|EAI_AGAIN|querySrv|queryTxt|getaddrinfo/i.test(message)) {
        return 'DNS_ERROR';
    }
    if (/Authentication failed|bad auth|SCRAM/i.test(message)) {
        return 'AUTH_FAILED';
    }
    if (/MongoServerError/.test(name) && [13, 18, 8000].includes(error.code)) {
        return 'AUTH_FAILED';
    }
    if (TRANSIENT_DB_ERROR.test(combined)) {
        return 'CONNECTION_LOST';
    }
    if (
        /Mongo(ose)?(ServerSelection|Network|Timeout)Error/i.test(name) ||
        /server selection|Could not connect to any servers|IP whitelist|connect (ETIMEDOUT|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH)|timed out/i.test(
            message
        )
    ) {
        return 'NETWORK_UNREACHABLE';
    }
    return 'UNKNOWN';
};

const sanitizeDbMessage = (message) =>
    String(message || '')
        .replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, 'mongodb://<redacted>')
        .replace(/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.mongodb\.net(?::\d+)?/gi, '<host>.mongodb.net')
        .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '<ip>')
        .slice(0, 400);

const DB_ERROR_HINTS = {
    MONGODB_URI_MISSING: 'Env var MONGODB_URI belum diisi di Vercel (Settings > Environment Variables).',
    INVALID_URI: 'Format connection string salah. Salin ulang tanpa tanda kutip atau spasi tambahan.',
    AUTH_FAILED: 'Username/password database salah, atau user belum punya akses ke database ini.',
    DNS_ERROR: 'DNS gagal me-resolve host MongoDB Atlas dari server.',
    NETWORK_UNREACHABLE:
        'Server tidak bisa menjangkau cluster. Buka Atlas > Network Access, izinkan 0.0.0.0/0, dan pastikan cluster aktif.',
    CONNECTION_LOST: 'Koneksi ke database terputus. Coba muat ulang; server akan menyambung ulang otomatis.',
    UNKNOWN: 'Cek Runtime Logs di dashboard server untuk detail error-nya.'
};

const SubdomainRecordSchema = new mongoose.Schema(
    {
        name: { type: String, required: true },
        type: { type: String, default: 'A' },
        target: { type: String, default: '' },
        cloudflareId: { type: String, default: null },
        createdAt: { type: Date, default: Date.now }
    },
    { _id: false }
);

const UserSchema = new mongoose.Schema(
    {
        ipAddress: { type: String, required: true, unique: true },
        usedQuota: { type: Number, default: 0 },
        subdomains: [String],
        records: [SubdomainRecordSchema]
    },
    { timestamps: true }
);

const DailyStatSchema = new mongoose.Schema({
    date: { type: String, required: true, unique: true },
    count: { type: Number, default: 0 }
});

const MetaSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    at: { type: Date, default: Date.now }
});

const User = mongoose.models.User || mongoose.model('User', UserSchema);
const DailyStat = mongoose.models.DailyStat || mongoose.model('DailyStat', DailyStatSchema);
const Meta = mongoose.models.Meta || mongoose.model('Meta', MetaSchema);

const isNetworkUnreachableError = (error) => {
    const kind = classifyDbError(error);
    return (
        kind === 'MONGODB_URI_MISSING' ||
        kind === 'DNS_ERROR' ||
        kind === 'NETWORK_UNREACHABLE'
    );
};

module.exports = {
    mongoose,
    connectDB,
    withDB,
    classifyDbError,
    isNetworkUnreachableError,
    sanitizeDbMessage,
    DB_ERROR_HINTS,
    User,
    DailyStat,
    Meta
};
