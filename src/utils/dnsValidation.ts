import type { RecordType } from '../types/dns';

export const DEFAULT_DOMAIN = 'publicfree.web.id';
export const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/;
export const IPV4_RE =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
export const HOSTNAME_RE =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const LEGACY_VERCEL_TARGETS = new Set(['cname.vercel-dns.com', 'cname.vercel-dns-017.com']);

export function normalizeSubdomainInput(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
}

export function normalizeTargetHost(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\.$/, '');
}

export function isPrivateIpv4(ip: string): boolean {
  if (!IPV4_RE.test(ip)) return false;
  const [a, b] = ip.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function isLegacyVercelCname(value: string): boolean {
  return LEGACY_VERCEL_TARGETS.has(normalizeTargetHost(value));
}

export interface SubdomainValidation {
  valid: boolean;
  normalized: string;
  error: string | null;
}

export function validateSubdomainName(
  raw: string,
  reservedList: string[]
): SubdomainValidation {
  const normalized = normalizeSubdomainInput(raw);
  if (!normalized) {
    return { valid: false, normalized, error: 'Masukkan nama subdomain terlebih dahulu.' };
  }
  if (normalized.length > 30 || !SUBDOMAIN_RE.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        'Gunakan huruf kecil, angka, atau strip (-), maks 30 karakter, dan tidak diawali/diakhiri strip.'
    };
  }
  if (reservedList.includes(normalized)) {
    return {
      valid: false,
      normalized,
      error: `Nama "${normalized}" dicadangkan untuk sistem PublicFree. Pilih nama lain.`
    };
  }
  return { valid: true, normalized, error: null };
}

export interface TargetValidation {
  valid: boolean;
  cleaned: string;
  error: string | null;
  warning: string | null;
}

export function validateTargetValue(
  raw: string,
  recordType: RecordType,
  subdomainNormalized = '',
  publicDomain = DEFAULT_DOMAIN
): TargetValidation {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      cleaned: '',
      error:
        recordType === 'A'
          ? 'Masukkan alamat IPv4 publik server VPS.'
          : 'Masukkan domain target CNAME (contoh: xxxx.vercel-dns-017.com).',
      warning: null
    };
  }

  if (recordType === 'A') {
    if (!IPV4_RE.test(trimmed)) {
      return {
        valid: false,
        cleaned: trimmed,
        error: 'Format IPv4 tidak valid. Contoh: 103.123.45.67',
        warning: null
      };
    }
    if (isPrivateIpv4(trimmed)) {
      return {
        valid: false,
        cleaned: trimmed,
        error: 'Alamat IP privat/lokal (127.x, 10.x, 192.168.x) tidak bisa dipakai. Gunakan IP publik VPS.',
        warning: null
      };
    }
    return { valid: true, cleaned: trimmed, error: null, warning: null };
  }

  const host = normalizeTargetHost(trimmed);
  if (/^https?:\/\//i.test(host) || host.includes('/') || !HOSTNAME_RE.test(host)) {
    return {
      valid: false,
      cleaned: host,
      error: 'Masukkan hostname CNAME tanpa http:// atau path, contoh: a1b2c3d4.vercel-dns-017.com',
      warning: null
    };
  }

  if (subdomainNormalized && host === `${subdomainNormalized}.${publicDomain}`) {
    return {
      valid: false,
      cleaned: host,
      error: 'Target CNAME tidak boleh mengarah ke subdomain itu sendiri.',
      warning: null
    };
  }

  const warning = isLegacyVercelCname(host)
    ? 'cname.vercel-dns.com adalah target lama. Vercel menyarankan CNAME unik per project (xxxx.vercel-dns-017.com) di Settings → Domains.'
    : null;

  return { valid: true, cleaned: host, error: null, warning };
}

export function formatIndonesianDate(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall back to execCommand below
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}
