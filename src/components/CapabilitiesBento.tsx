import { Activity, Cloud, Shield } from 'lucide-react';
import { SpotlightCard } from './SpotlightCard';

export function CapabilitiesBento() {
  return (
    <section id="arsitektur" aria-labelledby="arsitektur-title" className="mt-24 scroll-mt-24">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-[#f5b82e]">Arsitektur Layanan</p>
        <h2
          id="arsitektur-title"
          className="mt-2 font-display text-2xl font-bold tracking-tight text-[#f4f4f6] text-balance sm:text-3xl"
        >
          Infrastruktur DNS ringkas tanpa panel yang berbelit.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          Setiap permintaan dicatat langsung ke zona Cloudflare melalui API v4 dan diverifikasi
          terhadap resolver publik agar propagasi dapat dipantau secara transparan.
        </p>
      </div>

      {/* Asymmetric 12-column Bento Grid */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SpotlightCard className="p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-4">
            <span className="font-mono text-xs text-zinc-500">01</span>
            <Cloud className="h-5 w-5 text-[#f5b82e]" aria-hidden="true" />
          </div>
          <h3 className="mt-5 font-display text-lg font-bold text-[#f4f4f6]">
            Propagasi DNS Anycast Cloudflare
          </h3>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-400">
            Subdomain dibuat langsung melalui Cloudflare API v4 dengan konfigurasi{' '}
            <code className="font-mono text-xs text-zinc-200">TTL Auto</code> dan mode DNS-only agar
            hosting tujuan seperti Vercel, GitHub Pages, atau Certbot di VPS dapat menerbitkan
            sertifikat TLS sendiri tanpa konflik proxy.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/[0.06] pt-4 text-xs">
            <div>
              <p className="font-mono text-sm font-semibold text-[#f4f4f6]">A &amp; CNAME</p>
              <p className="mt-0.5 text-zinc-500">Dukungan record</p>
            </div>
            <div>
              <p className="font-mono text-sm font-semibold text-[#f4f4f6]">TTL Auto</p>
              <p className="mt-0.5 text-zinc-500">Propagasi cepat</p>
            </div>
            <div>
              <p className="font-mono text-sm font-semibold text-[#f4f4f6]">DNS-Only</p>
              <p className="mt-0.5 text-zinc-500">Kompatibel SSL</p>
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-4">
            <span className="font-mono text-xs text-zinc-500">02</span>
            <Activity className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          </div>
          <h3 className="mt-5 font-display text-lg font-bold text-[#f4f4f6]">
            Diagnostik DNS &amp; HTTPS Terpadu
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Tombol <strong className="font-semibold text-zinc-200">Cek</strong> di panel Domain Saya
            memeriksa resolver publik (<span className="font-mono text-xs text-zinc-200">1.1.1.1</span>{' '}
            &amp; <span className="font-mono text-xs text-zinc-200">8.8.8.8</span>), mencocokkan target
            CNAME/IP, dan menguji respons HTTPS serta kesiapan sertifikat SSL server tujuan.
          </p>
        </SpotlightCard>

        <SpotlightCard className="p-6 lg:col-span-12">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-zinc-500">03</span>
                <Shield className="h-4 w-4 text-[#f5b82e]" aria-hidden="true" />
                <span className="text-xs font-medium text-zinc-400">
                  Perlindungan Kuota &amp; Anti-Penyalahgunaan
                </span>
              </div>
              <h3 className="mt-3 font-display text-lg font-bold text-[#f4f4f6]">
                Verifikasi Berlapis &amp; Daftar Nama Sistem Terproteksi
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                Dilengkapi soal matematika bertanda tangan HMAC, Cloudflare Turnstile, pemblokiran
                alamat IP privat/lokal, pembatasan permintaan per IP, serta daftar proteksi nama
                sistem (seperti <code className="font-mono text-xs text-zinc-300">admin</code>,{' '}
                <code className="font-mono text-xs text-zinc-300">login</code>, dan{' '}
                <code className="font-mono text-xs text-zinc-300">api</code>).
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-6 border-t border-white/[0.06] pt-4 text-xs md:border-t-0 md:border-l md:pt-0 md:pl-6">
              <div>
                <p className="font-mono text-base font-semibold tabular-nums text-[#f5b82e]">2×</p>
                <p className="mt-0.5 text-zinc-500">Kuota per IP</p>
              </div>
              <div>
                <p className="font-mono text-base font-semibold tabular-nums text-[#f4f4f6]">
                  HMAC
                </p>
                <p className="mt-0.5 text-zinc-500">Token verifikasi</p>
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}
