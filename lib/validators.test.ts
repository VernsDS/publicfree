import test from 'node:test';
import assert from 'node:assert/strict';
import validators from './validators.js';

const {
    normalizeName,
    isValidIpv4,
    isPrivateOrReservedIp,
    isValidHostname,
    isLegacyVercelTarget,
    safeDecodeUriParam,
    validateCreatePayload
} = validators;

test('normalizeName trims, lowercases, and strips trailing dot', () => {
    assert.equal(normalizeName('  MyApp. '), 'myapp');
    assert.equal(normalizeName('DEMO.PUBLICFREE.WEB.ID.'), 'demo.publicfree.web.id');
});

test('isValidIpv4 validates public IPv4 strings strictly', () => {
    assert.equal(isValidIpv4('103.123.45.67'), true);
    assert.equal(isValidIpv4('1.1.1.1'), true);
    assert.equal(isValidIpv4('256.1.1.1'), false);
    assert.equal(isValidIpv4('01.2.3.4'), false);
    assert.equal(isValidIpv4('103.123.45'), false);
    assert.equal(isValidIpv4('not-an-ip'), false);
});

test('isPrivateOrReservedIp blocks loopback, private, link-local, and metadata ranges', () => {
    assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
    assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
    assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
    assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('103.123.45.67'), false);
    assert.equal(isPrivateOrReservedIp('76.76.21.21'), false);
});

test('isValidHostname validates clean CNAME hostnames and rejects URLs', () => {
    assert.equal(isValidHostname('a1b2c3d4.vercel-dns-017.com'), true);
    assert.equal(isValidHostname('user.github.io'), true);
    assert.equal(isValidHostname('https://user.github.io'), false);
    assert.equal(isValidHostname('localhost'), false);
    assert.equal(isValidHostname('example.com/path'), false);
});

test('isLegacyVercelTarget detects deprecated Vercel CNAME targets', () => {
    assert.equal(isLegacyVercelTarget('cname.vercel-dns.com'), true);
    assert.equal(isLegacyVercelTarget('cname.vercel-dns-017.com.'), true);
    assert.equal(isLegacyVercelTarget('a1b2c3d4.vercel-dns-017.com'), false);
});

test('safeDecodeUriParam gracefully handles malformed percent encoding', () => {
    assert.deepEqual(safeDecodeUriParam('demo.publicfree.web.id'), {
        ok: true,
        value: 'demo.publicfree.web.id'
    });
    assert.deepEqual(safeDecodeUriParam('%E0%A4%A'), { ok: false, value: '' });
});

test('validateCreatePayload rejects reserved names, private IPs, and self-referential CNAME', () => {
    const reserved = validateCreatePayload({
        subdomain: 'admin',
        recordType: 'A',
        target: '103.123.45.67'
    });
    assert.equal(reserved.ok, false);

    const privateIp = validateCreatePayload({
        subdomain: 'my-vps',
        recordType: 'A',
        target: '127.0.0.1'
    });
    assert.equal(privateIp.ok, false);

    const selfCname = validateCreatePayload({
        subdomain: 'loop',
        recordType: 'CNAME',
        target: 'loop.publicfree.web.id'
    });
    assert.equal(selfCname.ok, false);

    const validA = validateCreatePayload({
        subdomain: 'my-vps-01',
        recordType: 'A',
        target: '103.123.45.67',
        captchaToken: 'tok',
        captchaAnswer: '42'
    });
    assert.equal(validA.ok, true);
    assert.equal(validA.data.fqdn, 'my-vps-01.publicfree.web.id');
});
