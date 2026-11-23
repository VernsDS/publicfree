# Dokumentasi Projek: FreeSubdomain (publicfree.web.id)

## Deskripsi Singkat
Aplikasi web dan REST API untuk membuat, memeriksa, menyinkronkan, dan menghapus subdomain gratis di bawah `.publicfree.web.id` melalui **Cloudflare DNS API** (A Record & CNAME).

## Arsitektur

### Frontend (`src/`)
- **Stack**: React 19, TypeScript, Vite, Tailwind CSS v4, Motion (`motion/react`), dan Lucide Icons (`lucide-react`).
- **Fitur**:
  - Live DNS Zone & Topology Preview yang mengikuti input subdomain, tipe record, dan target secara real-time.
  - Konsol pembuatan subdomain dengan kuota per-IP, validasi real-time (termasuk nama cadangan & blokir IP privat), verifikasi matematika bertanda tangan HMAC, dan Cloudflare Turnstile.
  - Panel manajemen **Domain Saya** dengan cek propagasi DNS + probe HTTPS/SSL, salin cepat, sinkronisasi Cloudflare, dan konfirmasi hapus dua langkah.
  - Panduan konfigurasi dinamis untuk Vercel, VPS (Nginx + Certbot), dan GitHub Pages.

### Backend (`server.js` + `lib/`)
- `server.js` — Express entrypoint untuk REST API (`/api/*`) dan penyajian static bundle (`dist/`).
- `lib/config.js` — Konfigurasi environment, batas kuota per IP, dan daftar nama subdomain yang dicadangkan.
- `lib/validators.js` — Validasi input subdomain, hostname CNAME, IPv4 publik, dan perlindungan terhadap IP privat/loopback.
- `lib/captcha.js` — Generator & verifikator soal matematika bertanda tangan HMAC-SHA256.
- `lib/cloudflare.js` — Integrasi Cloudflare API v4 (CRUD DNS record, zone health, dan verifikasi Turnstile).
- `lib/domainCheck.js` — Pemeriksa DNS publik (`1.1.1.1`, `8.8.8.8`) dan probe HTTPS/TLS dengan perlindungan target IP non-publik.
- `lib/db.js` & `lib/store.js` — Koneksi MongoDB Atlas (`mongoose`), skema data kuota/statistik harian WIB, dan fallback in-memory untuk pratinjau lokal tanpa `.env`.
- `lib/rateLimit.js` — Pembatas permintaan per IP berbasis memori dengan pembersihan bucket kedaluwarsa.

## Menjalankan Secara Lokal
```bash
npm install
npm run build
npm start
```

## Pengujian
```bash
npm run lint
npm test
```