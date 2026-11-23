import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudCog,
  Copy,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { DomainCheckResult, DomainCheckStatus, SubdomainRecord } from '../types/dns';
import { dnsApi } from '../utils/api';
import { copyToClipboard, formatIndonesianDate } from '../utils/dnsValidation';

interface DomainDrawerProps {
  open: boolean;
  used: number;
  limit: number;
  subdomains: SubdomainRecord[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRefresh: () => void;
  onSync: () => Promise<string>;
  onDelete: (name: string) => Promise<string>;
  onCreateNew: () => void;
}

function checkSeverity(status: DomainCheckStatus): 'ok' | 'warn' | 'bad' {
  if (status === 'active') return 'ok';
  if (status === 'pending' || status === 'dns_mismatch' || status === 'dead_target') return 'warn';
  return 'bad';
}

export function DomainDrawer({
  open,
  used,
  limit,
  subdomains,
  loading,
  error,
  onClose,
  onRefresh,
  onSync,
  onDelete,
  onCreateNew
}: DomainDrawerProps) {
  const [search, setSearch] = useState('');
  const [drawerAlert, setDrawerAlert] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [copiedName, setCopiedName] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState<string | null>(null);
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const [checkingName, setCheckingName] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, DomainCheckResult | { error: string }>>({});

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const confirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setDrawerAlert(null);
    setConfirmName(null);
    document.body.style.overflow = 'hidden';
    const frame = window.requestAnimationFrame(() => closeBtnRef.current?.focus());

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    };
  }, [open, onClose]);

  const filtered = subdomains.filter((item) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.target.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q)
    );
  });

  const handleCopy = async (name: string) => {
    const ok = await copyToClipboard(name);
    if (ok) {
      setCopiedName(name);
      window.setTimeout(() => setCopiedName((cur) => (cur === name ? null : cur)), 1500);
    }
  };

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setDrawerAlert(null);
    try {
      const message = await onSync();
      setDrawerAlert({ kind: 'success', message });
    } catch (err) {
      setDrawerAlert({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Gagal sinkronisasi dengan Cloudflare.'
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCheck = async (item: SubdomainRecord) => {
    if (checkingName) return;
    setCheckingName(item.name);
    try {
      const response = await dnsApi.checkSubdomain(item.name);
      setChecks((prev) => ({ ...prev, [item.name]: response.check }));
    } catch (err) {
      setChecks((prev) => ({
        ...prev,
        [item.name]: {
          error: err instanceof Error ? err.message : 'Gagal memeriksa domain.'
        }
      }));
    } finally {
      setCheckingName(null);
    }
  };

  const handleDeleteClick = async (item: SubdomainRecord) => {
    if (deletingName) return;

    if (confirmName !== item.name) {
      setConfirmName(item.name);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = window.setTimeout(() => setConfirmName(null), 4000);
      return;
    }

    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    setConfirmName(null);
    setDeletingName(item.name);
    setDrawerAlert(null);
    try {
      const message = await onDelete(item.name);
      setDrawerAlert({ kind: 'success', message });
    } catch (err) {
      setDrawerAlert({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghapus subdomain.'
      });
    } finally {
      setDeletingName(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          {/* Dialog panel */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="domains-drawer-title"
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="specular-edge relative z-10 flex max-h-[88vh] w-full max-w-xl flex-col rounded-t-2xl border border-white/[0.12] bg-[#111114] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="domains-drawer-title"
                  className="font-display text-lg font-bold tracking-tight text-[#f4f4f6]"
                >
                  Domain Saya
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Subdomain aktif yang terdaftar dari IP Address kamu saat ini.
                </p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Tutup panel Domain Saya"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.08] bg-[#16161a] text-zinc-400 transition-colors hover:border-white/[0.18] hover:text-[#f4f4f6]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Search filter when multiple items exist */}
            {subdomains.length > 1 && (
              <div className="relative mt-4">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari subdomain atau target..."
                  aria-label="Cari subdomain"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090c] py-2 pr-3 pl-9 text-xs text-[#f4f4f6] placeholder:text-zinc-500 focus:border-[#f5b82e]/60 focus:outline-none"
                />
              </div>
            )}

            {/* Drawer status alert */}
            {drawerAlert && (
              <div
                role="status"
                aria-live="polite"
                className={`mt-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                  drawerAlert.kind === 'error'
                    ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                }`}
              >
                {drawerAlert.kind === 'error' ? (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                )}
                <span>{drawerAlert.message}</span>
              </div>
            )}

            {/* List content */}
            <div className="subtle-scroll mt-4 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {loading ? (
                <div className="space-y-2.5" aria-label="Memuat daftar domain">
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="h-[74px] animate-pulse rounded-xl border border-white/[0.06] bg-[#16161a]"
                    />
                  ))}
                </div>
              ) : error ? (
                <div className="rounded-xl border border-white/[0.06] bg-[#0b0b0e] px-4 py-8 text-center">
                  <p className="text-xs text-rose-300">{error}</p>
                  <button
                    type="button"
                    onClick={onRefresh}
                    className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#16161a] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#f5b82e]/50 hover:text-[#facc56]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Coba lagi</span>
                  </button>
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-white/[0.06] bg-[#0b0b0e] px-5 py-10 text-center">
                  <Globe className="mx-auto h-7 w-7 text-zinc-600" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-zinc-300">
                    {subdomains.length === 0
                      ? 'Belum ada subdomain dari IP ini'
                      : 'Tidak ada subdomain yang cocok'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {subdomains.length === 0
                      ? 'Buat subdomain pertamamu lewat konsol generator.'
                      : 'Coba kata kunci pencarian lain.'}
                  </p>
                  {subdomains.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateNew();
                      }}
                      className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f5b82e] px-4 py-2 text-xs font-bold text-[#09090b] hover:bg-[#facc56]"
                    >
                      Buat Subdomain Sekarang
                    </button>
                  )}
                </div>
              ) : (
                filtered.map((item) => {
                  const diag = checks[item.name];
                  const isChecking = checkingName === item.name;
                  const isDeleting = deletingName === item.name;
                  const isConfirming = confirmName === item.name;
                  const formattedDate = formatIndonesianDate(item.createdAt);

                  return (
                    <div
                      key={item.name}
                      className="rounded-xl border border-white/[0.07] bg-[#16161a]/80 p-3.5 transition-colors hover:border-white/[0.12]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-mono text-sm font-semibold text-[#f4f4f6]">
                            {item.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-zinc-400">
                            <span className="font-semibold text-[#f5b82e]">{item.type || 'A'}</span>
                            {item.target && (
                              <>
                                <span aria-hidden="true" className="text-zinc-600">
                                  ·
                                </span>
                                <span className="break-all text-zinc-300">{item.target}</span>
                              </>
                            )}
                            {formattedDate && (
                              <>
                                <span aria-hidden="true" className="text-zinc-600">
                                  ·
                                </span>
                                <span className="text-zinc-500">{formattedDate}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCheck(item)}
                            disabled={Boolean(checkingName)}
                            aria-label={`Cek status DNS ${item.name}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.09] bg-[#0b0b0e] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition-colors hover:border-[#f5b82e]/50 hover:text-[#facc56] disabled:opacity-50"
                          >
                            {isChecking ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Activity className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{isChecking ? 'Cek...' : 'Cek'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(item.name)}
                            aria-label={`Salin ${item.name}`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.09] bg-[#0b0b0e] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-[#f4f4f6]"
                          >
                            {copiedName === item.name ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                                <span className="text-emerald-300">Tersalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteClick(item)}
                            disabled={Boolean(deletingName)}
                            aria-label={
                              isConfirming
                                ? `Konfirmasi hapus ${item.name}`
                                : `Hapus ${item.name}`
                            }
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              isConfirming
                                ? 'border-rose-500 bg-rose-500 text-[#120406]'
                                : 'border-rose-500/30 bg-transparent text-rose-300 hover:bg-rose-500/15'
                            }`}
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>
                              {isDeleting ? 'Hapus...' : isConfirming ? 'Yakin?' : 'Hapus'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Diagnostic result block */}
                      {diag && (
                        <div
                          role="status"
                          aria-live="polite"
                          className={`mt-3 rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
                            'error' in diag
                              ? 'border-rose-500/30 bg-rose-500/[0.08] text-rose-200'
                              : checkSeverity(diag.status) === 'ok'
                                ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-100'
                                : checkSeverity(diag.status) === 'warn'
                                  ? 'border-amber-500/30 bg-amber-500/[0.08] text-amber-100'
                                  : 'border-rose-500/30 bg-rose-500/[0.08] text-rose-100'
                          }`}
                        >
                          {'error' in diag ? (
                            <p>{diag.error}</p>
                          ) : (
                            <>
                              <div className="flex items-center gap-1.5 font-semibold">
                                {checkSeverity(diag.status) === 'ok' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                                ) : checkSeverity(diag.status) === 'warn' ? (
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                                ) : (
                                  <AlertCircle className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                                )}
                                <span>{diag.title}</span>
                              </div>
                              <p className="mt-1 text-zinc-200/90">{diag.message}</p>
                              {diag.hint && (
                                <p className="mt-1 text-[11px] text-zinc-400">{diag.hint}</p>
                              )}
                              <p className="mt-2 font-mono text-[10.5px] text-zinc-400">
                                {[
                                  diag.dns.cname ? `CNAME → ${diag.dns.cname}` : null,
                                  diag.dns.addresses.length
                                    ? `IP → ${diag.dns.addresses.join(', ')}`
                                    : null,
                                  !diag.dns.cname && !diag.dns.addresses.length
                                    ? 'DNS → belum terbaca'
                                    : null,
                                  diag.http?.status ? `HTTP → ${diag.http.status}` : null,
                                  diag.http?.server ? `Server → ${diag.http.server}` : null
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4 text-xs text-zinc-400">
              <span className="font-mono tabular-nums">
                {used} / {limit} kuota terpakai
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#16161a] px-3 py-1.5 text-xs font-semibold text-zinc-300 transition-colors hover:border-[#f5b82e]/50 hover:text-[#facc56] disabled:opacity-50"
                >
                  <CloudCog
                    className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{syncing ? 'Menyinkronkan...' : 'Sinkron Cloudflare'}</span>
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#16161a] px-3 py-1.5 text-xs font-semibold text-zinc-300 transition-colors hover:border-white/[0.2] hover:text-[#f4f4f6] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Muat ulang</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
