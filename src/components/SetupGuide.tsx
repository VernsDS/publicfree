import { useState } from 'react';
import { Check, Copy, GitBranch, Layers, Server, Terminal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { copyToClipboard, normalizeSubdomainInput } from '../utils/dnsValidation';
import { SpotlightCard } from './SpotlightCard';

type GuideTab = 'vercel' | 'vps' | 'github';

interface SetupGuideProps {
  subdomainDraft: string;
  publicDomain: string;
}

export function SetupGuide({ subdomainDraft, publicDomain }: SetupGuideProps) {
  const [tab, setTab] = useState<GuideTab>('vercel');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sub = normalizeSubdomainInput(subdomainDraft) || 'namamu';
  const fqdn = `${sub}.${publicDomain}`;

  const nginxConfig = `server {
    listen 80;
    server_name ${fqdn};

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}`;

  const certbotCmd = `sudo certbot --nginx -d ${fqdn}`;
  const ufwCmd = `sudo ufw allow 80,443/tcp`;

  const handleCopy = async (id: string, value: string) => {
    const ok = await copyToClipboard(value);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    }
  };

  return (
    <section id="panduan" aria-labelledby="panduan-title" className="mt-24 scroll-mt-24">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-xl">
          <p className="text-xs font-semibold text-[#f5b82e]">Panduan Konfigurasi</p>
          <h2
            id="panduan-title"
            className="mt-2 font-display text-2xl font-bold tracking-tight text-[#f4f4f6] text-balance sm:text-3xl"
          >
            Hubungkan ke hosting dalam beberapa langkah.
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Siapkan aplikasi di hosting tujuan terlebih dahulu, lalu arahkan record DNS dari form di
            atas. Perintah di bawah otomatis mengikuti nama subdomain yang kamu ketik.
          </p>
        </div>

        {/* Interactive platform tab switcher */}
        <div
          role="tablist"
          aria-label="Pilih panduan hosting"
          className="inline-flex shrink-0 self-start rounded-xl border border-white/[0.08] bg-[#111114] p-1 md:self-auto"
        >
          {(
            [
              { id: 'vercel' as GuideTab, label: 'Vercel', Icon: Layers },
              { id: 'vps' as GuideTab, label: 'VPS · Nginx', Icon: Server },
              { id: 'github' as GuideTab, label: 'GitHub Pages', Icon: GitBranch }
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`relative flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active ? 'text-[#09090b]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="guideTabThumb"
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

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="mt-6"
        >
          {tab === 'vercel' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <SpotlightCard className="p-6 lg:col-span-7">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="font-semibold text-[#f4f4f6]">Langkah Setup Vercel</span>
                  <span className="font-mono text-[#f5b82e]">Record CNAME</span>
                </div>

                <ol className="mt-5 space-y-3.5 text-sm leading-relaxed text-zinc-300">
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">01</span>
                    <span>
                      Deploy project di Vercel hingga URL{' '}
                      <code className="font-mono text-xs text-zinc-100">*.vercel.app</code> bisa
                      diakses normal.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">02</span>
                    <span>
                      Buka <strong className="font-semibold text-zinc-100">Project → Settings → Domains → Add</strong>,
                      lalu masukkan <code className="font-mono text-xs text-zinc-100">{fqdn}</code>.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">03</span>
                    <span>
                      Salin nilai CNAME unik yang diberikan Vercel (contoh:{' '}
                      <code className="font-mono text-xs text-zinc-100">
                        a1b2c3d4.vercel-dns-017.com
                      </code>
                      ). Hindari target lama{' '}
                      <code className="font-mono text-xs text-zinc-400">cname.vercel-dns.com</code>.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">04</span>
                    <span>
                      Di form generator atas, pilih <strong className="text-zinc-100">CNAME · Vercel</strong>,
                      tempel nilai tersebut, lalu klik <strong className="text-zinc-100">Buat Subdomain</strong>.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">05</span>
                    <span>
                      Tunggu 1–5 menit hingga status di Vercel menjadi{' '}
                      <em className="text-zinc-100">Valid Configuration</em>, lalu verifikasi lewat
                      tombol <strong className="text-zinc-100">Cek</strong> di panel Domain Saya.
                    </span>
                  </li>
                </ol>
              </SpotlightCard>

              <SpotlightCard className="p-6 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                    <Terminal className="h-3.5 w-3.5 text-[#f5b82e]" aria-hidden="true" />
                    <span>Ringkasan Record Vercel</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('vercel-fqdn', fqdn)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/[0.08] bg-[#09090c] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#f5b82e]/50 hover:text-[#facc56]"
                  >
                    {copiedId === 'vercel-fqdn' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        <span className="text-emerald-300">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Salin Domain</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-4 space-y-2.5 rounded-xl border border-white/[0.06] bg-[#09090c] p-4 font-mono text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="text-zinc-500">Type</span>
                    <span className="text-[#f5b82e]">CNAME</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-zinc-500">Host</span>
                    <span className="truncate text-zinc-100">{fqdn}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-zinc-500">Value</span>
                    <span className="truncate text-emerald-300">xxxx.vercel-dns-017.com</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-zinc-500">Proxy</span>
                    <span className="text-zinc-300">DNS Only (SSL otomatis Vercel)</span>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-zinc-400">
                  Jika Vercel menampilkan <span className="text-zinc-200">Invalid Configuration</span>,
                  pastikan subdomain sudah ditambahkan di menu Domains project terkait dan target
                  CNAME sama persis dengan nilai unik yang diminta.
                </p>
              </SpotlightCard>
            </div>
          )}

          {tab === 'vps' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <SpotlightCard className="p-6 lg:col-span-6">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="font-semibold text-[#f4f4f6]">Langkah Setup VPS + SSL</span>
                  <span className="font-mono text-[#f5b82e]">Record A</span>
                </div>

                <ol className="mt-5 space-y-3.5 text-sm leading-relaxed text-zinc-300">
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">01</span>
                    <span>
                      Pastikan aplikasi sudah berjalan di VPS. Uji lokal dengan{' '}
                      <code className="font-mono text-xs text-zinc-100">
                        curl -I http://127.0.0.1:3000
                      </code>
                      .
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">02</span>
                    <span className="flex-1">
                      Buka port HTTP &amp; HTTPS pada firewall VPS:
                      <span className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#09090c] px-3 py-2 font-mono text-xs text-zinc-200">
                        <code>{ufwCmd}</code>
                        <button
                          type="button"
                          onClick={() => handleCopy('ufw', ufwCmd)}
                          aria-label="Salin perintah firewall ufw"
                          className="cursor-pointer text-zinc-400 hover:text-[#facc56]"
                        >
                          {copiedId === 'ufw' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </span>
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">03</span>
                    <span>
                      Di form generator atas, pilih <strong className="text-zinc-100">A · VPS</strong>{' '}
                      dan masukkan alamat IPv4 publik server kamu.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">04</span>
                    <span className="flex-1">
                      Pasang blok server Nginx di samping, lalu terbitkan sertifikat SSL gratis:
                      <span className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#09090c] px-3 py-2 font-mono text-xs text-zinc-200">
                        <code className="truncate">{certbotCmd}</code>
                        <button
                          type="button"
                          onClick={() => handleCopy('certbot', certbotCmd)}
                          aria-label="Salin perintah certbot"
                          className="shrink-0 cursor-pointer text-zinc-400 hover:text-[#facc56]"
                        >
                          {copiedId === 'certbot' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </span>
                    </span>
                  </li>
                </ol>
              </SpotlightCard>

              <SpotlightCard className="p-6 lg:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-300">
                    <Terminal className="h-3.5 w-3.5 text-[#f5b82e]" aria-hidden="true" />
                    <span>/etc/nginx/sites-available/{sub}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('nginx', nginxConfig)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/[0.08] bg-[#09090c] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#f5b82e]/50 hover:text-[#facc56]"
                  >
                    {copiedId === 'nginx' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        <span className="text-emerald-300">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Salin Konfigurasi</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="subtle-scroll mt-4 overflow-x-auto rounded-xl border border-white/[0.06] bg-[#09090c] p-4 font-mono text-xs leading-relaxed text-zinc-300">
                  <code>{nginxConfig}</code>
                </pre>

                <p className="mt-3.5 text-xs text-zinc-500">
                  Setelah aktif, jalankan <strong className="text-zinc-300">Cek</strong> di panel
                  Domain Saya untuk memverifikasi status HTTP 200 dan sertifikat TLS.
                </p>
              </SpotlightCard>
            </div>
          )}

          {tab === 'github' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <SpotlightCard className="p-6 lg:col-span-7">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="font-semibold text-[#f4f4f6]">Langkah Setup GitHub Pages</span>
                  <span className="font-mono text-[#f5b82e]">Record CNAME</span>
                </div>

                <ol className="mt-5 space-y-3.5 text-sm leading-relaxed text-zinc-300">
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">01</span>
                    <span>
                      Di form generator atas, pilih <strong className="text-zinc-100">CNAME · Vercel</strong>{' '}
                      lalu isi target dengan domain GitHub Pages akun kamu:{' '}
                      <code className="font-mono text-xs text-zinc-100">username.github.io</code>.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">02</span>
                    <span>
                      Buka repository GitHub → <strong className="text-zinc-100">Settings → Pages</strong>{' '}
                      → bagian <strong className="text-zinc-100">Custom domain</strong>.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">03</span>
                    <span>
                      Masukkan <code className="font-mono text-xs text-zinc-100">{fqdn}</code> lalu
                      klik <strong className="text-zinc-100">Save</strong>. GitHub akan mengecek DNS
                      secara otomatis.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs font-semibold text-[#f5b82e]">04</span>
                    <span>
                      Setelah centang hijau muncul, aktifkan opsi{' '}
                      <strong className="text-zinc-100">Enforce HTTPS</strong> agar situs berjalan di
                      TLS penuh.
                    </span>
                  </li>
                </ol>
              </SpotlightCard>

              <SpotlightCard className="p-6 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-300">
                    <Terminal className="h-3.5 w-3.5 text-[#f5b82e]" aria-hidden="true" />
                    <span>File CNAME (Opsional)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('gh-cname', fqdn)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/[0.08] bg-[#09090c] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#f5b82e]/50 hover:text-[#facc56]"
                  >
                    {copiedId === 'gh-cname' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        <span className="text-emerald-300">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Salin Isi CNAME</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="mt-4 rounded-xl border border-white/[0.06] bg-[#09090c] p-4 font-mono text-xs text-zinc-200">
                  <code>{fqdn}</code>
                </pre>

                <p className="mt-4 text-xs leading-relaxed text-zinc-400">
                  Jika menggunakan build tool (Vite / Next.js static export), letakkan file bernama{' '}
                  <code className="font-mono text-zinc-200">CNAME</code> berisi teks di atas di
                  dalam folder <code className="font-mono text-zinc-200">public/</code> agar tidak
                  tertimpa saat deploy ulang.
                </p>
              </SpotlightCard>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
