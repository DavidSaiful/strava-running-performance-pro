# Setup: GitHub sebagai server (Actions + Pages)

## Cara termudah (±5 menit)

1. **Aktifkan Pages (sekali klik):** buka https://github.com/DavidSaiful/strava-running-performance-pro/settings/pages, lalu di *Source* pilih **GitHub Actions**.
2. Buka **https://davidsaiful.github.io/strava-running-performance-pro/setup.html**, lalu ikuti 5 langkah di sana. Semua isian tersedia dengan tombol **Copy**, dan tautannya langsung menuju halaman yang tepat.

Panduan manual di bawah ini hanya sebagai cadangan.

---

Arsitektur:

- **GitHub Actions** = server. Setiap 4 jam (atau saat dijalankan manual), Actions mengambil data lari dari Strava API resmi memakai secret di GitHub Secrets, lalu mengenkripsinya (AES-256-GCM, kunci dari `DASHBOARD_PASSWORD`).
- **GitHub Pages** = dashboard di `https://davidsaiful.github.io/strava-running-performance-pro/`. Halaman hanya berisi data terenkripsi. Analitik dan AI coach dihitung di browser setelah password dimasukkan.
- Strava Client Secret dan token **tidak pernah** ada di kode, di halaman, atau di repo dalam bentuk terbaca. Refresh token disimpan terenkripsi di `data/token.enc`.

Ikuti langkah berikut sekali saja, dari laptop/PC atau HP.

## 1. Buat aplikasi Strava API

1. Buka https://www.strava.com/settings/api
2. Isi:
   - **Application Name:** Running Performance Pro
   - **Category:** Training
   - **Website:** `https://davidsaiful.github.io/strava-running-performance-pro/`
   - **Authorization Callback Domain:** `davidsaiful.github.io`
3. Simpan. Catat **Client ID** dan **Client Secret**.

## 2. Aktifkan GitHub Pages

Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## 3. Isi 3 secret pertama

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Nama | Isi |
|---|---|
| `STRAVA_CLIENT_ID` | Client ID dari langkah 1 |
| `STRAVA_CLIENT_SECRET` | Client Secret dari langkah 1 |
| `DASHBOARD_PASSWORD` | Password pilihan Anda untuk membuka dashboard (min. 12 karakter) |

## 4. Izinkan akses Strava (ambil kode sekali pakai)

Kerjakan langkah ini tepat sebelum langkah 5.

1. Buka URL ini. Ganti `CLIENT_ID` dengan Client ID Anda:

   ```
   https://www.strava.com/oauth/authorize?client_id=CLIENT_ID&response_type=code&redirect_uri=http://localhost&approval_prompt=force&scope=read,activity:read_all,profile:read_all
   ```

2. Klik **Authorize**. Pastikan "View data about your private activities" tercentang.
3. Browser akan membuka `http://localhost/?state=&code=XXXX&scope=...`. Halamannya memang gagal dimuat, dan itu normal. Salin nilai setelah `code=` sampai sebelum `&`.
4. Tambahkan secret **`STRAVA_AUTH_CODE`** berisi kode tersebut.

## 5. Jalankan sync pertama

Repo → **Actions → "Strava sync & deploy dashboard" → Run workflow**.

Setelah run berwarna hijau:

- **Hapus secret `STRAVA_AUTH_CODE`**. Kodenya sudah ditukar dan tidak dipakai lagi.
- Buka **https://davidsaiful.github.io/strava-running-performance-pro/** di Chrome, lalu masukkan `DASHBOARD_PASSWORD`.

Run pertama mengambil detail HR untuk ±70 lari, karena batas API Strava adalah 100 panggilan per 15 menit. Sisanya dilengkapi otomatis di run berikutnya.

## Pemakaian sehari-hari

- Sync otomatis setiap 4 jam. Tombol **Sync** di dashboard membuka halaman workflow untuk menjalankannya manual.
- Ganti password: ubah secret `DASHBOARD_PASSWORD`, lalu jalankan workflow.
- Putus akses: https://www.strava.com/settings/apps → Revoke.

## Masalah umum

| Gejala | Solusi |
|---|---|
| Run berhenti dengan "Setup belum lengkap" | Cek ketiga secret dan `STRAVA_AUTH_CODE` |
| `Strava token 400` pada run pertama | Kode kedaluwarsa atau sudah terpakai. Ulangi langkah 4. |
| Halaman 404 | Pages belum diaktifkan dengan Source = GitHub Actions (langkah 2) |
| "Password salah" | Masukkan isi `DASHBOARD_PASSWORD` yang sama persis |
