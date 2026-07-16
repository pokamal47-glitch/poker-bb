# Panduan Hosting Poker BB (Gratis) supaya Bisa Dimainkan Bareng Teman

Ikuti langkah-langkah ini berurutan. Semua gratis, tidak perlu kartu kredit.

Ringkasan alur: **Neon** (database) → **GitHub** (simpan kode) → **Render** (jalankan aplikasi online).

---

## 1. Buat Database Gratis di Neon

1. Buka https://neon.tech di browser, klik **Sign up** (bisa pakai akun Google/GitHub).
2. Setelah masuk, klik **Create a project** (atau otomatis diarahkan ke situ).
   - Nama project: bebas, misal `poker-bb`.
   - Region: pilih yang terdekat (misal Singapore).
3. Setelah project dibuat, cari kotak **Connection string** di dashboard.
   - Pastikan yang dipilih adalah **Pooled connection** (biasanya sudah default).
   - Klik tombol copy pada string yang formatnya seperti:
     ```
     postgresql://username:password@ep-xxxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
     ```
4. **Simpan string ini** (paste sementara di Notepad) - ini yang akan jadi `DATABASE_URL` nanti di langkah Render.

---

## 2. Buat Akun GitHub & Simpan Kode

1. Buka https://github.com/signup, buat akun baru (isi email, password, username, verifikasi).
2. Setelah masuk, klik ikon **+** di kanan atas → **New repository**.
   - Repository name: `poker-bb` (atau nama lain, bebas).
   - Pilih **Private** (supaya kode tidak terlihat publik) atau **Public**, terserah Anda.
   - **Jangan** centang "Add a README file" (kita sudah punya kode).
   - Klik **Create repository**.
3. GitHub akan menampilkan halaman dengan URL repo, contohnya:
   `https://github.com/USERNAME-ANDA/poker-bb.git`
4. Di halaman repository, klik **Add file** → **Upload files** (atau **Upload a ZIP file** kalau ada).
5. Upload seluruh isi project Anda (pastikan termasuk folder `client/`, `server/`, dan file `package.json`, `render.yaml`, `DEPLOY.md`, `.gitignore`).
6. Klik **Commit changes** dan pastikan commit masuk ke branch `main`.

---

## 3. Deploy ke Render (Hosting Gratis)

1. Buka https://render.com, klik **Get Started**, daftar/login (bisa pakai akun GitHub Anda langsung supaya otomatis terhubung).
2. Kalau daftar pakai GitHub, Render akan minta izin akses ke repository Anda - izinkan akses ke repo Anda yang dibuat di langkah 2.
3. Di dashboard Render, klik **New +** → **Web Service**.
4. Pilih repo Anda dari daftar, klik **Connect**.
5. Isi konfigurasi:
   - **Name**: `poker-bb` (ini akan jadi bagian dari URL, misal `poker-bb.onrender.com`)
   - **Region**: Singapore (paling dekat dengan Indonesia)
   - **Branch**: `main`
   - **Build Command**: `npm run build`
   - **Start Command**: `npm run start`
   - **Instance Type**: **Free**
6. Scroll ke bagian **Environment Variables**, klik **Add Environment Variable**, tambahkan dua ini:
   | Key | Value |
   |---|---|
   | `DATABASE_URL` | *(paste connection string dari Neon langkah 1)* |
   | `JWT_SECRET` | *(ketik teks acak apa saja, misal `rahasia-poker-bb-2026-xyz`)* |
7. Klik **Create Web Service**. Render akan mulai build & deploy (tunggu 2-5 menit, bisa dilihat progressnya di tab **Logs**).
8. Setelah selesai (status berubah jadi **Live**), Anda akan mendapat URL seperti:
   ```
   https://poker-bb.onrender.com
   ```
   **Ini link yang dibagikan ke teman-teman Anda** supaya bisa main bersama dari mana saja (tidak perlu WiFi yang sama lagi)!

---

## 4. Catatan Penting (Free Tier Render)

- Layanan gratis Render akan "tertidur" otomatis kalau tidak ada yang mengakses selama ~15 menit. Saat ada yang membuka link lagi, server butuh **~30-60 detik untuk bangun** sebelum halaman muncul - ini normal, tunggu saja sebentar.
- **Data (akun, chip, riwayat game) TETAP AMAN** walau server tertidur/restart, karena sudah disimpan permanen di database Neon, bukan lagi di file lokal.
- Kalau ingin server selalu aktif tanpa delay bangun, bisa upgrade ke plan **Starter** (~$7/bulan) di pengaturan Render kapan saja.

---

## 5. Update Kode di Kemudian Hari

Setiap kali saya (atau Anda) mengubah kode lagi, cukup:
```bash
git add .
git commit -m "update fitur baru"
git push
```
Render otomatis akan build & deploy ulang setiap ada push baru ke branch `main`.
