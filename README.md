# Poker BB - Multiplayer Poker App

Aplikasi poker Texas Hold'em multiplayer untuk bermain bersama teman-teman, dengan sistem login dan penyimpanan data.

## Fitur

- **Registrasi & Login** - Akun pengguna dengan JWT authentication
- **Multiplayer Real-time** - Bermain bersama teman via WebSocket (Socket.io)
- **Texas Hold'em** - Permainan poker lengkap dengan betting rounds
- **Ruangan Pribadi** - Buat ruangan dengan kode unik, bagikan ke teman
- **Data Tersimpan** - Chip, statistik, dan riwayat permainan disimpan permanen di database cloud (Postgres/Neon)
- **10.000 Chips Gratis** - Setiap akun baru mendapat 10.000 chips
- **Timer Giliran & Time Bank** - Auto check/fold kalau waktu habis, seperti Zynga Poker

## Cara Menjalankan

### Prasyarat
- Node.js 18+ terinstall

### Instalasi

```bash
# Install semua dependencies
npm run install:all
```

### Menjalankan

```bash
# Jalankan server + client sekaligus
npm run dev
```

- **Frontend**: http://localhost:5173
- **Backend**: http://localhost:3002

### Bermain Bersama Teman

1. Daftar / Login di aplikasi
2. Klik **Buat Ruangan** dan atur blind & buy-in
3. Bagikan **kode ruangan** (contoh: ABC123) ke teman-temanmu
4. Temanmu klik **Gabung Ruangan** dan masukkan kode
5. Semua pemain klik **Siap Main**
6. Host klik **Mulai Game**
7. Main poker!

## Tech Stack

- **Frontend**: React + Vite
- **Backend**: Node.js + Express
- **Real-time**: Socket.io
- **Database**: PostgreSQL (gratis via [Neon](https://neon.tech)). Kalau `DATABASE_URL` belum diset, otomatis fallback ke file JSON lokal (`server/data/`) supaya development tanpa setup DB tetap bisa jalan.
- **Auth**: JWT + bcrypt

## Struktur Project

```
poker-bb-project/
├── client/          # React frontend
│   └── src/
│       ├── pages/   # Login, Register, Lobby, GameRoom
│       └── components/
├── server/          # Node.js backend
│   ├── index.js     # Express + Socket.io server (juga serve build client di production)
│   ├── poker.js     # Texas Hold'em game engine
│   ├── auth.js      # JWT authentication
│   ├── database.js  # PostgreSQL (Neon) + fallback JSON lokal
│   └── .env.example # Contoh variabel environment
├── render.yaml       # Blueprint deploy ke Render.com
└── package.json
```

## Hosting Online (Main Bareng Teman via Internet)

Lihat panduan lengkap langkah-demi-langkah di [`DEPLOY.md`](./DEPLOY.md) untuk deploy aplikasi ini secara gratis ke internet (Neon + GitHub + Render), supaya teman-temanmu bisa mengakses lewat satu link tanpa perlu berada di jaringan WiFi yang sama.
