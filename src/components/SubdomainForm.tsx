import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  Layers,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { RecordType, SubdomainRecord } from '../types/dns';
import {
  copyToClipboard,
  validateSubdomainName,
  validateTargetValue
} from '../utils/dnsValidation';
import { SpotlightCard } from './SpotlightCard';

declare global {
  interface Window {
    turnstile?: {
      getResponse: () => string;
      reset: () => void;
    };
  }
}

interface SubdomainFormProps {
  publicDomain: string;
  used: number;
  limit: number;
  statusLoaded: boolean;
  statusError: string | null;
  reservedList: string[];
  turnstileEnabled: boolean;
  captchaQuestion: string;
  captchaToken: string;
  captchaLoading: boolean;
  subdomain: string;
  recordType: RecordType;
  target: string;
  onSubdomainChange: (val: string) => void;
  onRecordTypeChange: (val: RecordType) => void;
  onTargetChange: (val: string) => void;
  onRefreshCaptcha: () => void;
  onRetryStatus: () => void;
  onOpenDomains: () => void;
  onSubmitCreate: (payload: {
    subdomain: string;
    recordType: RecordType;
    target: string;
    captchaToken: string;
    captchaAnswer: string;
    cfToken: string;
  }) => Promise<{ subdomain: SubdomainRecord; message: string; warning: string | null }>;
}

const TURNSTILE_SITEKEY = '0x4AAAAAAFsfB6KZrDAddSnQ';

export function SubdomainForm({
  publicDomain,
  used,
  limit,
  statusLoaded,
  statusError,
  reservedList,
  turnstileEnabled,
  captchaQuestion,
  captchaToken,
  captchaLoading,
  subdomain,
  recordType,
  target,
  onSubdomainChange,
  onRecordTypeChange,
  onTargetChange,
  onRefreshCaptcha,
  onRetryStatus,
  onOpenDomains,
  onSubmitCreate
}: SubdomainFormProps) {
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subdomainError, setSubdomainError] = useState<string | null>(null);
  const [targetError, setTargetError] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ kind: 'error' | 'success' | 'warning'; message: string } | null>(null);
  const [createdRecord, setCreatedRecord] = useState<SubdomainRecord | null>(null);
  const [copiedResult, setCopiedResult] = useState(false);
  const [turnstileBlocked, setTurnstileBlocked] = useState(false);

  const subInputRef = useRef<HTMLInputElement>(null);
  const targetInputRef = useRef<HTMLInputElement>(null);
  const captchaInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!turnstileEnabled) return;
    const timer = window.setTimeout(() => {
      if (typeof window.turnstile === 'undefined') {
        setTurnstileBlocked(true);
      }
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [turnstileEnabled]);

  const quotaPct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const quotaFull = statusLoaded && used >= limit;
  const remaining = Math.max(0, limit - used);

  // Live soft warning when typing legacy Vercel target
  const targetPreviewCheck = target.trim()
    ? validateTargetValue(target, recordType, subdomain, publicDomain)
    : null;

  const getTurnstileResponse = () => {
    if (typeof window.turnstile?.getResponse !== 'function') return '';
    try {
      return window.turnstile.getResponse() || '';
    } catch {
      return '';
    }
  };

  const resetTurnstile = () => {
    if (typeof window.turnstile?.reset !== 'function') return;
    try {
      window.turnstile.reset();
    } catch {
      // ignore if not rendered
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting || quotaFull) return;

    setAlert(null);
    setCreatedRecord(null);
    setSubdomainError(null);
    setTargetError(null);
    setCaptchaError(null);

    const subCheck = validateSubdomainName(subdomain, reservedList);
    if (!subCheck.valid) {
      setSubdomainError(subCheck.error);
      subInputRef.current?.focus();
      return;
    }

    const tgtCheck = validateTargetValue(target, recordType, subCheck.normalized, publicDomain);
    if (!tgtCheck.valid) {
      setTargetError(tgtCheck.error);
      targetInputRef.current?.focus();
      return;
    }

    const answer = captchaAnswer.trim();
    if (!/^\d{1,3}$/.test(answer)) {
      setCaptchaError('Isi jawaban berupa angka dari soal verifikasi.');
      captchaInputRef.current?.focus();
      return;
    }

    if (!captchaToken) {
      setAlert({ kind: 'error', message: 'Soal verifikasi belum siap. Klik "Ganti soal" lalu coba lagi.' });
      return;
    }

    const cfToken = getTurnstileResponse();
    if (turnstileEnabled && typeof window.turnstile !== 'undefined' && !cfToken) {
      setAlert({
        kind: 'error',
        message: 'Selesaikan dulu verifikasi Cloudflare di bawah sebelum membuat subdomain.'
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmitCreate({
        subdomain: subCheck.normalized,
        recordType,
        target: tgtCheck.cleaned,
        captchaToken,
        captchaAnswer: answer,
        cfToken
      });

      setCreatedRecord(result.subdomain);
      setAlert({
        kind: result.warning ? 'warning' : 'success',
        message: result.warning ? `${result.message} ${result.warning}` : result.message
      });
      setCaptchaAnswer('');
      onSubdomainChange('');
      onTargetChange('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal membuat subdomain.';
      setAlert({ kind: 'error', message });
      setCaptchaAnswer('');
    } finally {
      setSubmitting(false);
      onRefreshCaptcha();
      resetTurnstile();
    }
  };

  const handleCopyResult = async () => {
    if (!createdRecord) return;
    const ok = await copyToClipboard(createdRecord.name);
    if (ok) {
      setCopiedResult(true);
      window.setTimeout(() => setCopiedResult(false), 1600);
    }
  };

  return (
    <SpotlightCard className="p-6 sm:p-7">
      <div className="flex items-center justify-between gap-4">
        <h2 id="formTitle" className="font-display text-xl font-bold tracking-tight text-[#f4f4f6]">
          Buat Subdomain
        </h2>
        <span className="font-mono text-xs tabular-nums text-zinc-400">
          {statusError ? 'Gagal memuat' : statusLoaded ? `${used} / ${limit} kuota` : 'Memuat...'}
        </span>
      </div>

      {/* Quota progress section */}
      <div className="mt-4 border-b border-white/[0.07] pb-5">
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
          <span>
            Limit IP Kamu <span aria-hidden="true">·</span> 1 IP = {limit} kuota
          </span>
          {statusError && (
            <button
              type="button"
              onClick={onRetryStatus}
              className="cursor-pointer font-semibold text-[#f5b82e] underline-offset-4 hover:underline"
            >
              Coba lagi
            </button>
          )}
        </div>

        <div
          role="progressbar"
          aria-label="Kuota subdomain terpakai"
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]"
        >
          <motion.div
            initial={false}
            animate={{ width: `${quotaPct}%` }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className={`h-full rounded-full ${
              quotaFull
                ? 'bg-rose-500'
                : 'bg-gradient-to-r from-[#f5b82e] to-[#facc56]'
            }`}
          />
        </div>

        <p className="mt-2 text-xs text-zinc-500">
          {statusError
            ? statusError
            : !statusLoaded
              ? 'Mengecek kuota IP kamu...'
              : quotaFull
                ? 'Kuota habis untuk IP Address ini. Hapus salah satu domain lama untuk membuat yang baru.'
                : `Tersisa ${remaining} dari ${limit} kuota untuk IP Address ini.`}
        </p>
      </div>

      {/* Provisioning Form */}
      <form id="createForm" onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        {/* Subdomain name */}
        <div>
          <label htmlFor="subdomain" className="mb-1.5 block text-xs font-semibold text-zinc-300">
            Nama subdomain
          </label>
          <div
            className={`flex items-stretch overflow-hidden rounded-xl border bg-[#09090c] transition-colors focus-within:ring-2 ${
              subdomainError
                ? 'border-rose-500/70 focus-within:border-rose-400 focus-within:ring-rose-500/20'
                : 'border-white/[0.1] focus-within:border-[#f5b82e]/70 focus-within:ring-[#f5b82e]/15'
            }`}
          >
            <input
              ref={subInputRef}
              id="subdomain"
              name="subdomain"
              type="text"
              value={subdomain}
              onChange={(e) => {
                onSubdomainChange(e.target.value);
                if (subdomainError) setSubdomainError(null);
              }}
              placeholder="namamu"
              maxLength={30}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(subdomainError)}
              aria-describedby="subdomain-help"
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 font-mono text-sm text-[#f4f4f6] placeholder:text-zinc-600 focus:outline-none"
            />
            <span className="flex shrink-0 items-center border-l border-white/[0.08] bg-[#121216] px-3 font-mono text-xs text-zinc-400">
              .{publicDomain}
            </span>
          </div>
          <p
            id="subdomain-help"
            className={`mt-1.5 text-xs leading-relaxed ${
              subdomainError ? 'text-rose-400' : 'text-zinc-500'
            }`}
          >
            {subdomainError ||
              'Huruf kecil, angka, dan strip (-), maks 30 karakter. Nama sistem seperti admin, api, atau login tidak tersedia.'}
          </p>
        </div>

        {/* Record type segmented switcher with Motion layoutId */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Tipe record DNS</span>
          <div
            role="group"
            aria-label="Tipe record"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090c] p-1"
          >
            {(
              [
                { type: 'A' as RecordType, label: 'A · VPS', Icon: Server },
                { type: 'CNAME' as RecordType, label: 'CNAME · Vercel', Icon: Layers }
              ] as const
            ).map(({ type, label, Icon }) => {
              const active = recordType === type;
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onRecordTypeChange(type);
                    setTargetError(null);
                  }}
                  className={`relative flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors ${
                    active ? 'text-[#09090b]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="recordTypeThumb"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[#f5b82e]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Target IPv4 / CNAME */}
        <div>
          <label htmlFor="target" className="mb-1.5 block text-xs font-semibold text-zinc-300">
            {recordType === 'A' ? 'Alamat IPv4 Publik' : 'Target CNAME'}
          </label>
          <input
            ref={targetInputRef}
            id="target"
            name="target"
            type="text"
            value={target}
            onChange={(e) => {
              onTargetChange(e.target.value);
              if (targetError) setTargetError(null);
            }}
            placeholder={recordType === 'A' ? '103.123.45.67' : 'a1b2c3d4.vercel-dns-017.com'}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(targetError)}
            aria-describedby="target-help"
            className={`w-full rounded-xl border bg-[#09090c] px-3.5 py-3 font-mono text-sm text-[#f4f4f6] placeholder:text-zinc-600 transition-colors focus:outline-none focus:ring-2 ${
              targetError
                ? 'border-rose-500/70 focus:border-rose-400 focus:ring-rose-500/20'
                : 'border-white/[0.1] focus:border-[#f5b82e]/70 focus:ring-[#f5b82e]/15'
            }`}
          />
          <p
            id="target-help"
            className={`mt-1.5 text-xs leading-relaxed ${
              targetError
                ? 'text-rose-400'
                : targetPreviewCheck?.warning
                  ? 'text-amber-300'
                  : 'text-zinc-500'
            }`}
          >
            {targetError ||
              targetPreviewCheck?.warning ||
              (recordType === 'A'
                ? 'Masukkan IPv4 publik server VPS kamu (contoh: 103.123.45.67).'
                : 'Salin persis dari Vercel → Project → Settings → Domains (xxxx.vercel-dns-017.com).')}
          </p>
        </div>

        {/* Human verification (HMAC math + optional Turnstile) */}
        <div className="rounded-xl border border-white/[0.08] bg-[#09090c] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
              <ShieldCheck className="h-3.5 w-3.5 text-[#f5b82e]" aria-hidden="true" />
              <span>Verifikasi manusia</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setCaptchaAnswer('');
                setCaptchaError(null);
                onRefreshCaptcha();
              }}
              disabled={captchaLoading}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-[#f5b82e] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${captchaLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Ganti soal</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <span
              id="captchaQuestion"
              className="font-mono text-base font-semibold tabular-nums text-[#f4f4f6]"
            >
              {captchaLoading ? 'Memuat...' : captchaQuestion || '—'}
            </span>
            <span className="font-mono text-sm text-zinc-500">=</span>
            <input
              ref={captchaInputRef}
              id="captchaAnswer"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={3}
              placeholder="?"
              value={captchaAnswer}
              onChange={(e) => {
                setCaptchaAnswer(e.target.value.replace(/[^\d]/g, ''));
                if (captchaError) setCaptchaError(null);
              }}
              aria-label="Jawaban soal verifikasi"
              aria-invalid={Boolean(captchaError)}
              className={`w-20 rounded-lg border bg-[#111114] px-3 py-2 text-center font-mono text-sm font-semibold tabular-nums text-[#f4f4f6] placeholder:text-zinc-600 focus:outline-none focus:ring-2 ${
                captchaError
                  ? 'border-rose-500/70 focus:border-rose-400 focus:ring-rose-500/20'
                  : 'border-white/[0.1] focus:border-[#f5b82e]/70 focus:ring-[#f5b82e]/15'
              }`}
            />
          </div>

          <p className={`mt-2 text-xs ${captchaError ? 'text-rose-400' : 'text-zinc-500'}`}>
            {captchaError || 'Jawab soal penjumlahan atau perkalian di atas.'}
          </p>

          {turnstileEnabled && (
            <div className="mt-3 overflow-hidden">
              <div
                className="cf-turnstile"
                data-sitekey={TURNSTILE_SITEKEY}
                data-theme="dark"
                data-size="flexible"
                data-language="id"
              />
              {turnstileBlocked && (
                <p className="mt-1.5 text-xs text-amber-300">
                  Captcha Cloudflare tidak dapat dimuat. Nonaktifkan pemblokir iklan lalu muat ulang
                  halaman.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Submit CTA */}
        <motion.button
          type="submit"
          whileTap={submitting || quotaFull ? undefined : { scale: 0.985 }}
          disabled={submitting || quotaFull}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#f5b82e] px-5 py-3.5 text-sm font-bold text-[#09090b] transition-colors hover:bg-[#facc56] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Memproses DNS...</span>
            </>
          ) : quotaFull ? (
            <span>Limit Kuota Tercapai</span>
          ) : (
            <>
              <span>Buat Subdomain</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </motion.button>
      </form>

      {/* Secondary drawer trigger */}
      <button
        type="button"
        onClick={onOpenDomains}
        className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/[0.09] bg-transparent px-4 py-2.5 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/[0.18] hover:bg-white/[0.03] hover:text-[#f4f4f6]"
      >
        <FolderOpen className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
        <span>Kelola List Domain Saya</span>
      </button>

      {/* Feedback alerts & Created result */}
      <AnimatePresence mode="wait">
        {alert && (
          <motion.div
            key={alert.message}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className={`mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${
              alert.kind === 'error'
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                : alert.kind === 'warning'
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {alert.kind === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            ) : alert.kind === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            )}
            <span>{alert.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {createdRecord && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] px-3.5 py-3"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-emerald-400">Subdomain terdaftar</p>
              <p className="truncate font-mono text-sm font-semibold text-[#f4f4f6]">
                {createdRecord.name}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyResult}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-[#09090c] px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500 hover:text-[#04140c]"
            >
              {copiedResult ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </SpotlightCard>
  );
}
