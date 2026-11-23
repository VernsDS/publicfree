import test from 'node:test';
import assert from 'node:assert/strict';
import captcha from './captcha.js';

const { createChallenge, verifyChallenge, CAPTCHA_TTL_MS } = captcha;

const solveQuestion = (question: string): number => {
    if (question.includes('×')) {
        const [a, b] = question.split('×').map((part) => Number(part.trim()));
        return a * b;
    }
    const [a, b] = question.split('+').map((part) => Number(part.trim()));
    return a + b;
};

test('createChallenge and verifyChallenge succeed for correct answer', () => {
    const now = 1_700_000_000_000;
    const secret = 'test-secret-key';
    const challenge = createChallenge(now, secret);
    const answer = solveQuestion(challenge.question);

    const verified = verifyChallenge(challenge.token, String(answer), now + 1000, secret);
    assert.deepEqual(verified, { ok: true });
});

test('verifyChallenge rejects wrong answer, tampered token, and expired token', () => {
    const now = 1_700_000_000_000;
    const secret = 'test-secret-key';
    const challenge = createChallenge(now, secret);
    const answer = solveQuestion(challenge.question);

    assert.deepEqual(
        verifyChallenge(challenge.token, String(answer + 1), now + 1000, secret),
        { ok: false, reason: 'answer' }
    );

    assert.deepEqual(
        verifyChallenge(`${challenge.token}x`, String(answer), now + 1000, secret),
        { ok: false, reason: 'answer' }
    );

    assert.deepEqual(
        verifyChallenge(challenge.token, String(answer), now + CAPTCHA_TTL_MS + 1, secret),
        { ok: false, reason: 'expired' }
    );

    assert.deepEqual(verifyChallenge('invalid-token', '10', now, secret), {
        ok: false,
        reason: 'format'
    });
});
