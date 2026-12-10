# STRAVA RUNNING PERFORMANCE PRO

Dashboard performa lari + Training Analytics + AI Running Coach, dibangun di atas **Strava API resmi (OAuth 2.0)**.
Semua angka dihitung dari aktivitas Strava milik atlet yang login — tidak ada data contoh atau karangan.

**Stack:** Next.js 14 (App Router, React, TypeScript) · Tailwind · Recharts · PostgreSQL / Supabase · Claude API (opsional)

## Fitur
| Modul | Isi |
|---|---|
| Strava Integration | OAuth resmi, refresh token otomatis, sync inkremental, detail aktivitas + stream HR, best efforts, zona HR Strava, webhook real-time, cron |
| Dashboard | Total jarak, aktivitas, waktu, avg pace, best pace, avg HR, weekly & monthly mileage, grafik Fitness/Fatigue/Form |
| Training Analytics | Pace progression, zona HR (dari stream detik-per-detik), weekly training load (TRIMP), long run progress, consistency score, recovery monitoring (TSB, ACWR, monotoni), efisiensi aerobik |
| AI Running Coach | Skor kesiapan harian, rekomendasi hari ini, program 30 hari adaptif (progresi ≤10%/minggu, deload minggu ke-4, auto-turun saat ACWR > 1,3 / TSB < −25), target pace & HR personal, narasi AI (Claude) opsional |

### Model sports science
- **Load:** Banister TRIMP dari histogram HR (stream) → fallback rata-rata HR → fallback estimasi (ditandai).
- **CTL/ATL/TSB:** EWMA 42 hari / 7 hari.
- **ACWR:** beban 7 hari ÷ rata-rata mingguan 28 hari. Zona: <0,8 · 0,8–1,3 · 1,3–1,5 · >1,5.
- **Zona HR:** HRR/Karvonen (default), % Max HR, atau zona Strava atlet.
- **Pace target:** ekuivalen 5K via Riegel dari best effort 120 hari terakhir.

## Keamanan
- `STRAVA_CLIENT_SECRET`, token, dan API key **hanya** di environment variable server.
- Access/refresh token disimpan terenkripsi **AES-256-GCM** di database; tidak pernah dikirim ke browser.
- Sesi: cookie HMAC-signed, `HttpOnly`, `Secure`, `SameSite=Lax`. OAuth `state` anti-CSRF + cek `Origin` pada POST.
- Supabase: RLS aktif dan akses `anon`/`authenticated` dicabut — semua akses lewat server.
- Header keamanan (HSTS, X-Frame-Options, nosniff). `.env` di-`.gitignore`.
- Rate limit: sync manual 1×/45 dtk, AI 3×/10 menit, detail Strava dibatasi 20 aktivitas per sync.

## 0. Paling mudah: GitHub sebagai server (tanpa server sendiri)
Lihat **[SETUP-GITHUB.md](SETUP-GITHUB.md)**: GitHub Actions menyinkronkan Strava setiap 4 jam, GitHub Pages menampilkan dashboard (data terenkripsi password).

## 1. Buat aplikasi Strava API
1. Buka https://www.strava.com/settings/api → buat aplikasi.
2. **Authorization Callback Domain** = domain dashboard Anda (mis. `run.domainanda.com`).
3. Catat **Client ID** dan **Client Secret**.

## 2. Deploy — Ubuntu + Apache2 (server sendiri)
```bash
git clone https://github.com/<user>/strava-running-performance-pro.git
cd strava-running-performance-pro
sudo bash deploy/deploy.sh setup run.domainanda.com   # PostgreSQL, Node 20, Apache vhost, HTTPS, systemd, cron
nano .env                                              # isi STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET (opsional ANTHROPIC_API_KEY)
bash deploy/deploy.sh                                  # build, migrasi, restart
bash deploy/register-webhook.sh                        # aktifkan sync real-time
```
Buka `https://run.domainanda.com` di Chrome → **Connect with Strava**.

## 2b. Deploy — Vercel + Supabase
1. Supabase: buat project → SQL Editor → jalankan `db/schema.sql`.
2. Vercel: import repo GitHub → isi env dari `.env.example` (`DATABASE_URL` = connection string Supabase *session pooler*, `PGSSLMODE=require`).
3. Deploy, lalu jalankan `deploy/register-webhook.sh` dari mesin mana pun dengan `.env` yang sama.

## 2c. Docker
```bash
cp .env.example .env   # isi semua nilai + POSTGRES_PASSWORD
docker compose up -d   # app di 127.0.0.1:3000, pasang reverse proxy HTTPS di depannya
```

## Pengembangan lokal
```bash
npm install
cp .env.example .env   # APP_URL=http://localhost:3000, callback domain Strava = localhost
node --env-file=.env scripts/migrate.mjs   # buat tabel
npm run dev
npm test               # unit test engine analitik & coach
```

## Struktur
```
db/schema.sql            skema PostgreSQL (athletes, strava_tokens, activities, best_efforts, sync_runs, coach_reports)
src/lib/strava.ts        OAuth, refresh token, klien API
src/lib/sync.ts          sync inkremental, detail, stream HR, best efforts
src/lib/physio.ts        zona HR, TRIMP, pace
src/lib/analytics.ts     semua metrik dashboard & analitik
src/lib/coach.ts         readiness + program 30 hari adaptif
src/lib/ai.ts            narasi Claude (hanya menerima metrik terhitung)
src/app/api/*            auth, sync, cron, webhook, settings, AI, hapus akun
src/app/(pages)          dashboard, analytics, coach, activities, settings, login
deploy/                  deploy.sh (Ubuntu+Apache), systemd, vhost, webhook
```

Program latihan bukan nasihat medis. Data aktivitas © Strava — *Powered by Strava*.
