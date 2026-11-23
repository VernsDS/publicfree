import { Globe } from 'lucide-react';
import { motion } from 'motion/react';

interface NavbarProps {
  domainCount: number;
  onOpenDomains: () => void;
}

export function Navbar({ domainCount, onOpenDomains }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090b]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-8 px-5 sm:px-6">
        {/* Zone 1: Single clean wordmark */}
        <a
          href="#top"
          className="shrink-0 whitespace-nowrap font-display text-lg font-extrabold tracking-tight text-[#f4f4f6] transition-opacity hover:opacity-90"
        >
          Free<span className="text-[#f5b82e]">Subdomain</span>
        </a>

        {/* Zone 2: Clean single-line text navigation */}
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-7 text-sm font-medium text-zinc-400 md:flex"
        >
          <a
            href="#generator"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-[#f4f4f6]"
          >
            Generator
          </a>
          <a
            href="#arsitektur"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-[#f4f4f6]"
          >
            Arsitektur
          </a>
          <a
            href="#panduan"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-[#f4f4f6]"
          >
            Panduan
          </a>
          <a
            href="#komunitas"
            className="shrink-0 whitespace-nowrap py-1 transition-colors hover:text-[#f4f4f6]"
          >
            Komunitas
          </a>
        </nav>

        {/* Zone 3: Single primary header action */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onOpenDomains}
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#16161a] px-4 py-2 text-xs font-semibold text-[#f4f4f6] transition-colors hover:border-[#f5b82e]/50 hover:text-[#facc56]"
        >
          <Globe className="h-3.5 w-3.5 text-[#f5b82e]" aria-hidden="true" />
          <span>Domain Saya</span>
          <span className="font-mono tabular-nums text-zinc-400">· {domainCount}</span>
        </motion.button>
      </div>
    </header>
  );
}
