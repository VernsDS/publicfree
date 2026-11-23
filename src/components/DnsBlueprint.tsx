import { useState } from 'react';
import { ArrowDown, ArrowRight, Check, Cloud, Copy, Globe, Layers, Server } from 'lucide-react';
import { motion } from 'motion/react';
import type { RecordType } from '../types/dns';
import { copyToClipboard, normalizeSubdomainInput } from '../utils/dnsValidation';
import { SpotlightCard } from './SpotlightCard';

interface DnsBlueprintProps {
  subdomainDraft: string;
  recordType: RecordType;
  targetDraft: string;
  publicDomain: string;
}

export function DnsBlueprint({
  subdomainDraft,
  recordType,
  targetDraft,
  publicDomain
}: DnsBlueprintProps) {
  const [copied, setCopied] = useState(false);

  const normalized = normalizeSubdomainInput(subdomainDraft) || 'namamu';
  const fqdn = `${normalized}.${publicDomain}`;
  const displayTarget =
    targetDraft.trim() ||
    (recordType === 'A' ? '103.123.45.67' : 'a1b2c3d4.vercel-dns-017.com');
  const zoneLine = `${fqdn}   IN   ${recordType}   ${displayTarget}`;

  const handleCopy = async () => {
    const ok = await copyToClipboard(fqdn);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <SpotlightCard className="mt-6 p-4 sm:mt-8 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-zinc-400">Pratinjau Zona DNS</p>
          <p className="mt-0.5 break-all font-mono text-sm font-medium text-[#f4f4f6] sm:truncate">
            {fqdn}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Salin alamat ${fqdn}`}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0c0c0f] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-[#f5b82e]/45 hover:text-[#facc56]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-300">Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salin FQDN</span>
            </>
          )}
        </button>
      </div>

      {/* Responsive 3-node routing flow: vertical on mobile (<640px), horizontal on tablet/desktop */}
      <div className="mt-4 grid grid-cols-1 items-center gap-2 text-xs sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0b0b0e] p-3 sm:block">
          <div className="flex min-w-0 items-center gap-2 text-zinc-400">
            <Globe className="h-3.5 w-3.5 shrink-0 text-zinc-300" aria-hidden="true" />
            <span className="truncate font-medium text-zinc-200">Pengunjung</span>
          </div>
          <p className="shrink-0 font-mono text-[11px] text-zinc-500 sm:mt-1 sm:truncate">
            HTTPS · 443
          </p>
        </div>

        <div className="flex justify-center text-zinc-600">
          <ArrowDown className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
          <ArrowRight className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#f5b82e]/25 bg-[#f5b82e]/[0.04] p-3 sm:block">
          <div className="flex min-w-0 items-center gap-2">
            <Cloud className="h-3.5 w-3.5 shrink-0 text-[#f5b82e]" aria-hidden="true" />
            <span className="truncate font-medium text-[#f4f4f6]">Cloudflare</span>
          </div>
          <p className="shrink-0 font-mono text-[11px] text-[#f5b82e]/85 sm:mt-1 sm:truncate">
            {recordType} · TTL Auto
          </p>
        </div>

        <div className="flex justify-center text-zinc-600">
          <ArrowDown className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
          <ArrowRight className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
        </div>

        <motion.div
          key={recordType}
          initial={{ opacity: 0.5, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0b0b0e] p-3 sm:block"
        >
          <div className="flex min-w-0 items-center gap-2 text-zinc-400">
            {recordType === 'A' ? (
              <Server className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
            ) : (
              <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
            )}
            <span className="truncate font-medium text-zinc-200">
              {recordType === 'A' ? 'Server VPS' : 'Vercel / Pages'}
            </span>
          </div>
          <p
            className="max-w-[55%] truncate font-mono text-[11px] text-zinc-400 sm:mt-1 sm:max-w-none"
            title={displayTarget}
          >
            {displayTarget}
          </p>
        </motion.div>
      </div>

      {/* Formatted DNS record line */}
      <div className="subtle-scroll mt-3.5 overflow-x-auto rounded-xl border border-white/[0.06] bg-[#09090c] px-3.5 py-2.5 font-mono text-[11.5px] leading-relaxed text-zinc-300">
        <span className="text-zinc-500">RECORD</span>{' '}
        <span className="text-[#f4f4f6]">{zoneLine}</span>
      </div>
    </SpotlightCard>
  );
}
