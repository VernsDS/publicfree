import { ArrowUpRight, MessageCircle } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard';

interface CommunityFooterProps {
  publicDomain: string;
  limit: number;
}

const WHATSAPP_CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb8s0TwAojYmQgDd5z33';

export function CommunityFooter({ publicDomain, limit }: CommunityFooterProps) {
  return (
    <div id="komunitas" className="mt-24 scroll-mt-24">
      <SpotlightCard className="p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <p className="text-xs font-semibold text-emerald-400">Saluran Komunitas</p>
            <h2 className="mt-1.5 font-display text-xl font-bold tracking-tight text-[#f4f4f6] sm:text-2xl">
              Info kuota tambahan, domain baru, &amp; status maintenance.
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Ikuti saluran WhatsApp resmi FreeSubdomain untuk pembaruan ekstensi domain gratis dan
              pemberitahuan perawatan server.
            </p>
          </div>

          <a
            href={WHATSAPP_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-[#04140c] transition-colors hover:bg-emerald-400"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Gabung Saluran WhatsApp</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </SpotlightCard>

      <footer className="mt-14 border-t border-white/[0.07] py-8">
        <div className="flex flex-col items-start justify-between gap-4 text-xs text-zinc-500 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-display text-sm font-bold text-zinc-200">
              Free<span className="text-[#f5b82e]">Subdomain</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              .{publicDomain} · Cloudflare DNS API · Kuota {limit} per IP
            </span>
          </div>

          <div className="flex items-center gap-5">
            <a href="#generator" className="transition-colors hover:text-zinc-200">
              Generator
            </a>
            <a href="#arsitektur" className="transition-colors hover:text-zinc-200">
              Arsitektur
            </a>
            <a href="#panduan" className="transition-colors hover:text-zinc-200">
              Panduan
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
