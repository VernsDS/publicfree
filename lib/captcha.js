const crypto = require('crypto');

// Use configured secret in production; fall back to ephemeral CSPRNG secret in memory.
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const CAPTCHA_TTL_MS = 5 * 60 * 1000;

const getCaptchaSecret = () =>
    process.env.CAPTCHA_SECRET ||
    process.env.TURNSTILE_SECRET_KEY ||
    process.env.CF_API_TOKEN ||
    EPHEMERAL_SECRET;

const randomInt = (min, max) => crypto.randomInt(min, max + 1);

const signChallenge = (nonce, exp, answer, secret = getCaptchaSecret()) =>
    crypto
        .createHmac('sha256', secret)
        .update(`${nonce}.${exp}.${answer}`)
        .digest('hex')
        .slice(0, 32);

const createChallenge = (now = Date.now(), secret = getCaptchaSecret()) => {
    const nonce = crypto.randomBytes(8).toString('hex');
    const exp = now + CAPTCHA_TTL_MS;
    let question;
    let answer;

    if (crypto.randomInt(0, 2) === 0) {
        const a = randomInt(2, 9);
        const b = randomInt(2, 11);
        answer = a * b;
        question = `${a} × ${b}`;
    } else {
        const a = randomInt(10, 79);
        const b = randomInt(2, 99 - a);
        answer = a + b;
        question = `${a} + ${b}`;
    }

    const signature = signChallenge(nonce, exp, answer, secret);
    return {
        question,
        token: `${nonce}.${exp}.${signature}`,
        expiresAt: exp
    };
};

const verifyChallenge = (token, answerRaw, now = Date.now(), secret = getCaptchaSecret()) => {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return { ok: false, reason: 'format' };

    const [nonce, expRaw, signature] = parts;
    const exp = Number(expRaw);

    if (!nonce || !Number.isFinite(exp) || !signature) {
        return { ok: false, reason: 'format' };
    }
    if (now > exp) {
        return { ok: false, reason: 'expired' };
    }

    const answer = String(answerRaw === undefined || answerRaw === null ? '' : answerRaw).trim();
    if (!/^\d{1,3}$/.test(answer)) {
        return { ok: false, reason: 'answer' };
    }

    const expected = signChallenge(nonce, exp, Number(answer), secret);
    const givenBuf = Buffer.from(signature, 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');

    if (givenBuf.length !== expectedBuf.length) {
        return { ok: false, reason: 'answer' };
    }

    return crypto.timingSafeEqual(givenBuf, expectedBuf)
        ? { ok: true }
        : { ok: false, reason: 'answer' };
};

module.exports = {
    CAPTCHA_TTL_MS,
    signChallenge,
    createChallenge,
    verifyChallenge
};
