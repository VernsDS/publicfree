import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSubdomainInput,
  isPrivateIpv4,
  validateSubdomainName,
  validateTargetValue
} from './dnsValidation';

test('normalizeSubdomainInput strips uppercase and disallowed characters', () => {
  assert.equal(normalizeSubdomainInput('  My_App 01! '), 'myapp01');
  assert.equal(normalizeSubdomainInput('dev-portfolio'), 'dev-portfolio');
});

test('validateSubdomainName enforces format and reserved list', () => {
  assert.equal(validateSubdomainName('admin', ['admin', 'api']).valid, false);
  assert.equal(validateSubdomainName('-bad', []).valid, false);
  assert.equal(validateSubdomainName('bad-', []).valid, false);
  assert.equal(validateSubdomainName('portfolio-26', ['admin']).valid, true);
});

test('isPrivateIpv4 identifies loopback and RFC1918 addresses', () => {
  assert.equal(isPrivateIpv4('127.0.0.1'), true);
  assert.equal(isPrivateIpv4('192.168.0.1'), true);
  assert.equal(isPrivateIpv4('10.20.30.40'), true);
  assert.equal(isPrivateIpv4('169.254.169.254'), true);
  assert.equal(isPrivateIpv4('103.123.45.67'), false);
});

test('validateTargetValue checks A records and warns on legacy Vercel CNAME', () => {
  assert.equal(validateTargetValue('103.123.45.67', 'A').valid, true);
  assert.equal(validateTargetValue('127.0.0.1', 'A').valid, false);

  const legacy = validateTargetValue('cname.vercel-dns.com', 'CNAME', 'app');
  assert.equal(legacy.valid, true);
  assert.ok(legacy.warning);

  const modern = validateTargetValue('a1b2c3d4.vercel-dns-017.com', 'CNAME', 'app');
  assert.equal(modern.valid, true);
  assert.equal(modern.warning, null);

  const selfLoop = validateTargetValue('app.publicfree.web.id', 'CNAME', 'app');
  assert.equal(selfLoop.valid, false);
});
