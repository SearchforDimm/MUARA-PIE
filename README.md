# MUARA

Perkiraan kondisi plawangan (mulut muara) Puger, Jember, per jam untuk 72 jam ke depan, dibuat untuk nelayan kecil.

MUARA menghitung seberapa ganas ombak di celah tempat perahu keluar-masuk. Bahannya ramalan gelombang asli, prediksi pasang surut BIG, dan fisika gelombang. Hasilnya berupa skala dari lebih tenang sampai lebih berbahaya, lengkap dengan alasannya. MUARA tidak pernah menyebut kondisi "aman": keputusan tetap di tangan nakhoda, dan peringatan BMKG selalu didahulukan.

Aplikasi ini dibuat untuk lomba Web Application TECHCOMFEST 2027.

# PASSWORD DB

LoMtZjvxRt233k3X

<p>
  <img src="docs/screenshot/kondisi.webp" width="240" alt="Halaman Kondisi: status plawangan sekarang dan garis waktu 72 jam">
  <img src="docs/screenshot/rincian-jam.webp" width="240" alt="Rincian jam: hasil 16 skenario dan penjelasan dari angka mesin">
  <img src="docs/screenshot/peta.webp" width="240" alt="Peta muara: zona ombak pecah sepanjang transek">
</p>

## Masalah

Kecelakaan di plawangan Puger terus berulang. Paper Untirta mencatat 61 kecelakaan sepanjang 2014 sampai April 2019, 26 di antaranya saat berangkat dan 35 saat pulang. Pada 2019 ada sekitar 2.237 perahu di bawah 5 GT di Puger.

Ramalan yang ada, baik dari BMKG maupun model global, menggambarkan laut lepas. Bahaya terbesar justru ada di mulut muara, tempat ombak meninggi dan pecah karena airnya dangkal, terutama saat surut. Pada 25 September 2025, misalnya, ombak lepas pantai hanya sekitar 2 m, tapi dua perahu celaka di pelawangan saat air surut terendah.

Belum ada informasi per jam yang memperhitungkan pasang surut tepat di titik muara. Belum ada juga cara sederhana untuk mencatat siapa yang sedang di laut dan memberi tahu kalau ada yang terlambat pulang.

## Solusi

MUARA membawa ramalan gelombang laut lepas ke mulut muara dengan fisika gelombang, lalu menampilkan hasilnya dalam bahasa yang mudah dibaca nelayan:

- Kondisi per jam untuk 72 jam, dengan plawangan dan laut lepas ditampilkan terpisah. Ada lima tingkat: lebih tenang, sedang, lebih berbahaya, sangat berbahaya, dan paling berbahaya.
- Jam-jam yang relatif lebih tenang, misalnya saat menunggu pasang.
- Penjelasan untuk setiap jam: ombak datang dari mana, periodenya berapa, dan air sedang pasang atau surut. Kalimatnya disusun otomatis dari angka mesin lewat template, tanpa AI.
- Peta muara yang menunjukkan di mana ombak mulai pecah, lengkap dengan pita ketidakpastiannya.
- Catatan melaut dan peringatan terlambat pulang untuk ketua kelompok, dengan tombol langsung ke Pos SAR.
- Halaman Bukti yang terbuka untuk umum, berisi hasil uji terhadap kecelakaan nyata dan citra satelit beserta semua asumsinya. Hasil yang lemah juga ditampilkan.

## Siapa yang memakai

| Peran                | Yang bisa dilakukan                                                                                                                         | Cara masuk                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Publik               | Melihat kondisi plawangan, rincian jam, peta, dan bukti                                                                                     | Tanpa login                    |
| Nelayan / nakhoda    | Mencatat rencana melaut, menekan "Saya sudah pulang", menyimpan data perahu                                                                 | Nomor HP + PIN, diundang ketua |
| Ketua kelompok (KUB) | Melihat papan laut, mendapat peringatan terlambat pulang, mencatat keberangkatan atas nama anggota, menghubungi Pos SAR, mengundang anggota | Nomor HP + PIN, diundang admin |
| Mitra SAR            | Melihat daftar perahu yang terlambat pulang, tanpa bisa mengubah apa pun                                                                    | Nomor HP + PIN, diundang admin |
| Admin tim            | Memantau kesehatan data, memasukkan peringatan BMKG, mengubah skenario (berversi, wajib alasan), membuat kelompok, membaca audit log        | Email + password + 2FA         |

Pembagian kewenangan ini dijalankan oleh database lewat Row Level Security. Admin tidak bisa mengubah angka keluaran mesin atau membaca catatan melaut nelayan, dan ketua hanya bisa melihat kelompoknya sendiri.

## Akun demo

Aplikasi: https://muarapie.vercel.app. Semua akun nelayan, ketua, dan SAR memakai PIN `582014`. Nomor HP berawalan 0800 sengaja dipakai supaya tidak tersambung ke nomor sungguhan.

| Peran | Masuk di | Login | Yang bisa dicoba |
|---|---|---|---|
| Nelayan | `/akun` | HP `0800 0000 001`, PIN `582014` | Pak Darman, perahu Sumber Rejeki. Catat rencana melaut, tekan "Saya sudah pulang" |
| Nelayan | `/akun` | HP `0800 0000 002`, PIN `582014` | Pak Sholeh, perahu Barokah. Catat rencana dengan perkiraan pulang yang sudah lewat untuk memicu peringatan terlambat |
| Ketua kelompok | `/akun` | HP `0800 0000 011`, PIN `582014` | Mas Rizal, KUB Demo Puger Kulon. Papan laut, catat keberangkatan anggota, undang anggota |
| Mitra SAR | `/akun` | HP `0800 0000 021`, PIN `582014` | Daftar perahu yang terlambat pulang |
| Admin | `/admin/masuk` | `admin.demo@muarapie.vercel.app`, password `MuaraDemo-2027!` | Peringatan BMKG, skenario berversi, kelompok, audit log |

Admin wajib memakai 2FA. Tambahkan akun baru di Google Authenticator dengan pilihan "Masukkan kunci penyiapan", lalu isi kode rahasia `CD3TGFM6XG4YE65J6BQCXJ3M22JF3STV` <!-- totp-admin-demo --> (jenis: berbasis waktu). Kode 6 angka dari aplikasi itu dipakai di langkah kedua login admin.

Akun-akun ini dibuat dengan `npm run seed:demo` dan hanya berisi data contoh. Selesai penjurian, ganti password admin dan PIN demo, atau nonaktifkan akunnya.

<p>
  <img src="docs/screenshot/melaut.webp" width="240" alt="Nelayan: sedang di laut, tombol Saya sudah pulang">
  <img src="docs/screenshot/kelompok.webp" width="240" alt="Ketua: peringatan terlambat pulang dan papan laut">
  <img src="docs/screenshot/peringatan-bmkg.webp" width="240" alt="Saat ada peringatan BMKG tinggi, jam-jam itu jadi paling berbahaya">
</p>

## Cara kerja mesin

```
Ramalan gelombang lepas pantai (Open-Meteo MFWAM, titik −8,54 / 113,45)
        +  muka laut dari prediksi pasut BIG
        ↓
Relasi dispersi (aproksimasi Hunt) → shoaling → refraksi (hukum Snell, arah hadap muara 230°)
        ↓
Kriteria pecah H ≥ γ·(d + η) untuk 16 skenario: kedalaman celah 2,0–3,5 m × indeks pecah γ 0,6–0,9
        ↓
Dibandingkan dengan pagi 04.00–07.00 WIB di bulan yang sama, 2016–2026 → persentil → tingkat
        ↓
Pagar fisika + peringatan BMKG → tampilan per jam
```

Kedalaman celah belum pernah diukur langsung, jadi mesin menghitungnya sebagai rentang skenario. Hasilnya lalu dijaga dua aturan fisika. Kalau tidak ada skenario yang memperkirakan ombak pecah, tingkatnya paling tinggi "Sedang". Kalau semua skenario pecah, tingkatnya paling rendah "Lebih berbahaya". Selama peringatan BMKG kategori tinggi ke atas berlaku, jam-jam itu ditampilkan "Paling berbahaya".

Mesinnya modul TypeScript terpisah (`packages/physics`) dengan 32 unit test numerik. Sebagian test membandingkan hasilnya dengan solusi dispersi eksak dan tabel teori gelombang linear.

## Hasil uji

Dua kecelakaan yang jamnya tercatat pasti, 19 Juli 2018 dan 25 September 2025, jatuh di 3% pagi paling ganas sejak 2016 (P99,8 dan P97).

Dari semua kasus terlihat dua pola. Pola pertama adalah swell ekstrem, yang sebenarnya sudah tertangkap ramalan laut lepas. Pola kedua adalah ombak biasa yang bertemu air surut di celah. Pola kedua ini tidak terlihat di ramalan biasa, dan pola inilah yang ingin ditangkap MUARA.

Pada citra Sentinel-2, hari yang dinilai ganas oleh mesin memperlihatkan zona ombak pecah selebar 232 sampai 256 m, sedangkan hari yang dinilai tenang hanya 0 sampai 36 m. Baru 5 citra yang bisa dipakai karena sisanya tertutup awan.

MUARA tidak memprediksi kecelakaan. Dengan 9 kasus, klaim seperti itu tidak bisa dipertanggungjawabkan, dan dampaknya di lapangan juga belum diukur. Rincian lengkapnya ada di halaman `/bukti`.

<p>
  <img src="docs/screenshot/bukti.webp" width="520" alt="Halaman Bukti">
  <img src="docs/screenshot/admin.webp" width="520" alt="Panel admin">
</p>

## Privasi

MUARA hanya menyimpan nama panggilan, nomor HP, kelompok, data perahu, dan rencana melaut dengan zona tujuan kasar. NIK, KTP/KK, lokasi GPS, dan nama tiap awak tidak diambil sama sekali.

PIN tidak pernah disimpan dalam bentuk aslinya. Catatan melaut terhapus otomatis setelah 90 hari, dan audit log tidak berisi data pribadi. Aturan ini mengacu ke UU PDP No. 27/2022.

## Teknologi

- Next.js 16 (App Router), Tailwind CSS 4, dan MapLibre untuk peta
- Supabase (Postgres + Auth) dengan Row Level Security, audit log yang tidak bisa diubah, dan tabel skenario yang hanya bisa ditambah versi baru
- Mesin fisika TypeScript sebagai paket terpisah, diuji dengan `node:test`
- GitHub Actions untuk CI dan sinkron ramalan per jam, hosting di Vercel

## Struktur folder

```
apps/web/            Aplikasi web: semua halaman, API, dan data turunan (src/data)
packages/physics/    Mesin fisika + unit test
supabase/            Migrasi database, seed, dan tes verifikasi RLS
scripts/             build-data (klimatologi & backtest), seed-pasut, seed-admin, smoke test
dataset/             Data asli: gelombang, pasut BIG, BATNAS, BMKG, Sentinel-2, kasus kecelakaan
docs/screenshot/     Gambar untuk README ini
```

## Arsitektur

```mermaid
flowchart LR
  OM[Open-Meteo Marine<br/>MFWAM, cadangan ECMWF] -->|tiap jam, GitHub Actions| CRON[/api/cron/sync-marine/]
  CRON --> DB[(Supabase Postgres)]
  BIG[Prediksi pasut BIG] -->|seed:pasut| DB
  ADM[Admin + 2FA] -->|peringatan BMKG, skenario berversi| DB
  DB --> APP[Next.js]
  OM -.->|cadangan bila cache kosong| APP
  APP --> PHY[packages/physics]
  KLIM[Klimatologi ERA5 + BIG 2016–2026] --> PHY
  PHY --> UI[Kondisi · Rincian jam · Peta · Bukti]
  NEL[Nelayan / Ketua / SAR] -->|HP + PIN| DB
```

Halaman publik tetap berjalan tanpa database. Data gelombang diambil langsung dari Open-Meteo, dan data pasut dari file BIG yang ikut dibundel dan berlaku sampai 28 Januari 2027.

## Menjalankan di komputer sendiri

```bash
npm install
npm test              # unit test mesin fisika
npm run dev           # buka http://localhost:3000
```

Tanpa `apps/web/.env.local`, halaman Kondisi, Peta, dan Bukti sudah bisa dipakai selama ada internet. Fitur akun butuh Supabase.

## Menyiapkan Supabase dan deploy

1. Buat proyek Supabase dan matikan "Allow new users to sign up", karena akun hanya dibuat lewat server.
2. Jalankan `npx supabase link`, lalu `npm run db:push` untuk menjalankan migrasi dan seed kelompok demo serta skenario v1.
3. Salin `apps/web/.env.example` menjadi `apps/web/.env.local`, lalu isi URL Supabase, publishable key, secret key, `PIN_AUTH_PEPPER` (64 karakter hex), dan `CRON_SECRET`.
4. Jalankan `npm run smoke:fase0` untuk mengecek auth, `npm run seed:admin` untuk membuat akun admin, dan `npm run seed:pasut` untuk mengisi tabel pasut.
5. Jalankan `supabase/tests/fase1_verifikasi.sql` di SQL Editor untuk menguji RLS.
6. Deploy `apps/web` ke Vercel dengan env yang sama, dan isi `NEXT_PUBLIC_SITE_URL` dengan URL produksi.
7. Di GitHub Secrets, isi `MUARA_SITE_URL` dan `MUARA_CRON_SECRET` supaya ramalan tersinkron tiap jam.
8. Jalankan `npm run seed:demo` untuk membuat akun demo setiap peran (lihat bagian "Akun demo"). Script ini juga mendaftarkan 2FA admin demo dan menulis kode rahasianya ke README ini.
9. Untuk akun sungguhan, masuk admin di `/admin/masuk`, daftarkan 2FA, buat kelompok, lalu undang ketua. Setelah itu ketua mengundang nelayan dari `/kelompok`.

Untuk menghitung ulang semua data turunan (klimatologi, backtest, validasi satelit) dari folder `dataset/`, jalankan `npm run data:build`. Perintah ini memakai mesin yang sama dengan aplikasi.

## Sumber data dan atribusi

- Data gelombang: Open-Meteo.com (CC BY 4.0), termasuk arsip ERA5-Ocean 2016 sampai 2026.
- Prediksi pasang surut: BIG (SRGI).
- Batimetri: BATNAS, BIG.
- Citra satelit: Contains modified Copernicus Sentinel data 2022-2026.
- Peringatan dini: Sumber: BMKG. Sampai izin integrasi tertulis keluar, peringatan dimasukkan manual oleh admin dengan tautan ke halaman resmi.
- Peta dasar: OpenFreeMap, © kontributor OpenStreetMap.
- Data kecelakaan dan jukung: paper Untirta (2019) dan berita lokal yang ditautkan di halaman Bukti.
