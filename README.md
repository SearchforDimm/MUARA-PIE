# MUARA

**Perkiraan kondisi plawangan (mulut muara) Puger, Jember, per jam untuk 72 jam ke depan, untuk nelayan kecil.**

MUARA menghitung seberapa ganas ombak di celah keluar-masuk perahu. Hitungannya memakai ramalan gelombang asli, prediksi pasang surut BIG, dan fisika gelombang. Hasilnya bukan status "aman", tapi skala **lebih tenang ↔ lebih berbahaya** beserta alasannya. Keputusan tetap di tangan nakhoda, dan peringatan BMKG selalu didahulukan.

Aplikasi ini dibuat untuk lomba Web Application TECHCOMFEST 2027.

<p>
  <img src="docs/screenshot/kondisi.webp" width="240" alt="Halaman Kondisi: status plawangan sekarang dan garis waktu 72 jam">
  <img src="docs/screenshot/rincian-jam.webp" width="240" alt="Rincian jam: hasil 16 skenario dan penjelasan dari angka mesin">
  <img src="docs/screenshot/peta.webp" width="240" alt="Peta muara: zona ombak pecah sepanjang transek">
</p>

---

## Masalah

- **Kecelakaan di plawangan terus berulang.** Paper Untirta mencatat 61 kecelakaan di Puger sepanjang 2014 sampai April 2019: 26 terjadi saat berangkat, 35 saat pulang. Jumlah perahu di bawah 5 GT di Puger sekitar 2.237 unit.
- **Ramalan "gelombang sedang" bisa menyesatkan.** Ramalan BMKG dan model global menggambarkan laut lepas, padahal bahaya terbesar ada di mulut muara. Di sana ombak meninggi dan pecah karena airnya dangkal, apalagi saat surut. Contohnya 25 September 2025: ombak lepas pantai hanya sekitar 2 m, tapi dua perahu celaka di pelawangan saat air surut terendah.
- **Belum ada informasi per jam** yang memperhitungkan pasang surut tepat di titik muara.
- **Belum ada sistem sederhana** untuk mencatat siapa yang sedang di laut dan memberi tahu kalau ada yang terlambat pulang.

## Solusi

MUARA membawa ramalan gelombang laut lepas ke mulut muara dengan fisika gelombang, lalu menampilkan hasilnya dalam bahasa yang mudah dibaca nelayan:

1. **Kondisi per jam (72 jam).** Plawangan dan laut lepas ditampilkan terpisah, dengan lima tingkat: lebih tenang, sedang, lebih berbahaya, sangat berbahaya, paling berbahaya.
2. **Jam yang relatif lebih tenang**, misalnya saat menunggu pasang. Jam ini tidak pernah disebut "aman".
3. **Penjelasan "kenapa"**: ombak datang dari mana, periodenya berapa, dan apakah air sedang pasang atau surut. Kalimat penjelasan disusun dari angka mesin, bukan dikarang AI.
4. **Peta muara** yang menunjukkan di mana ombak mulai pecah, lengkap dengan pita ketidakpastiannya.
5. **Catatan melaut dan peringatan terlambat pulang** ke ketua kelompok, dengan tombol langsung untuk menghubungi Pos SAR.
6. **Halaman Bukti** yang terbuka untuk umum. Isinya hasil uji terhadap kecelakaan nyata dan citra satelit, beserta semua asumsi, termasuk hasil yang lemah.

## Siapa yang memakai

| Peran | Yang bisa dilakukan | Cara masuk |
|---|---|---|
| **Publik** | Melihat kondisi plawangan, rincian jam, peta, dan bukti | Tanpa login |
| **Nelayan / nakhoda** | Mencatat rencana melaut, menekan "Saya sudah pulang", menyimpan data perahu | Nomor HP + PIN, diundang ketua |
| **Ketua kelompok (KUB)** | Melihat papan laut, mendapat peringatan terlambat pulang, mencatat keberangkatan atas nama anggota, menghubungi Pos SAR, mengundang anggota | Nomor HP + PIN, diundang admin |
| **Mitra SAR** | Melihat daftar perahu yang terlambat pulang (hanya lihat) | Nomor HP + PIN, diundang admin |
| **Admin tim** | Memantau kesehatan data, memasukkan peringatan BMKG, mengubah skenario (berversi, wajib alasan), membuat kelompok, membaca audit log | Email + password + 2FA |

Kewenangan dipisah di level database (Row Level Security):

- Admin **tidak bisa** mengubah angka keluaran mesin atau membaca catatan melaut nelayan.
- Ketua hanya melihat kelompoknya sendiri.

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

- Kedalaman celah belum pernah diukur, jadi dihitung sebagai **rentang skenario**, bukan satu angka.
- Bila tidak ada skenario yang memperkirakan ombak pecah, tingkatnya paling tinggi "Sedang". Bila semua skenario pecah, tingkatnya paling rendah "Lebih berbahaya".
- Selama peringatan BMKG kategori tinggi ke atas berlaku, jam-jam itu ditampilkan "Paling berbahaya".
- Mesin ditulis sebagai modul TypeScript (`packages/physics`) dengan **32 unit test numerik**, termasuk perbandingan dengan solusi dispersi eksak dan tabel teori gelombang linear.

## Hasil uji (ringkas)

- **Kecelakaan dengan jam pasti.** Dua kasus yang jamnya tercatat pasti, yaitu 19 Juli 2018 dan 25 September 2025, jatuh di **3% pagi paling ganas** sejak 2016 (P99,8 dan P97).
- **Dua pola kecelakaan:**
  - Swell ekstrem. Ramalan laut lepas sebenarnya sudah menangkap pola ini.
  - Ombak biasa yang bertemu surut di celah. Pola inilah yang tidak tertangkap ramalan biasa, dan di sinilah MUARA berguna.
- **Citra Sentinel-2.** Hari yang dinilai ganas oleh mesin memang memperlihatkan zona ombak pecah yang lebih lebar (232–256 m dibanding 0–36 m). Tapi baru 5 citra yang bisa dipakai, karena sisanya tertutup awan.
- **Yang tidak diklaim.** MUARA **tidak** memprediksi kecelakaan. Dengan 9 kasus, klaim seperti itu tidak bisa dipertanggungjawabkan. Dampak di lapangan juga belum diukur.

Rincian lengkapnya ada di halaman `/bukti` pada aplikasi.

<p>
  <img src="docs/screenshot/bukti.webp" width="520" alt="Halaman Bukti">
  <img src="docs/screenshot/admin.webp" width="520" alt="Panel admin">
</p>

## Privasi

Yang disimpan hanya yang perlu: nama panggilan, nomor HP, kelompok, data perahu, dan rencana melaut dengan zona tujuan kasar.

- **Tidak** ada NIK, KTP/KK, pelacakan GPS, maupun nama tiap awak.
- PIN tidak pernah disimpan dalam bentuk aslinya.
- Catatan melaut terhapus otomatis setelah 90 hari.
- Audit log tidak berisi data pribadi.

Semua ini mengacu ke UU PDP No. 27/2022.

---

## Teknologi

- **Next.js 16** (App Router) + **Tailwind CSS 4** + **MapLibre** untuk peta
- **Supabase** (Postgres + Auth) dengan Row Level Security, audit log yang tidak bisa diubah, dan skenario yang hanya bisa ditambah versi baru (append-only)
- **Mesin fisika TypeScript** sebagai paket terpisah, diuji dengan `node:test`
- **GitHub Actions** untuk CI dan sinkron ramalan per jam, hosting di **Vercel**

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

Halaman publik tetap berjalan tanpa database. Data gelombang diambil langsung dari Open-Meteo, dan data pasut dari file BIG yang dibundel (berlaku sampai 28 Januari 2027).

## Menjalankan di komputer sendiri

```bash
npm install
npm test              # unit test mesin fisika
npm run dev           # buka http://localhost:3000
```

Tanpa `apps/web/.env.local`, halaman Kondisi, Peta, dan Bukti sudah bisa dipakai (butuh internet). Fitur akun memerlukan Supabase.

## Menyiapkan Supabase dan deploy

1. Buat proyek Supabase dan matikan "Allow new users to sign up". Akun hanya dibuat lewat server.
2. Jalankan `npx supabase link`, lalu `npm run db:push`. Perintah ini menjalankan migrasi dan seed kelompok demo serta skenario v1.
3. Salin `apps/web/.env.example` menjadi `apps/web/.env.local`, lalu isi:
   - URL Supabase, publishable key, dan secret key
   - `PIN_AUTH_PEPPER` (64 karakter hex)
   - `CRON_SECRET`
4. Jalankan:
   - `npm run smoke:fase0` untuk mengecek auth
   - `npm run seed:admin` untuk membuat akun admin
   - `npm run seed:pasut` untuk mengisi tabel pasut
5. Jalankan `supabase/tests/fase1_verifikasi.sql` di SQL Editor untuk menguji RLS.
6. Deploy `apps/web` ke Vercel dengan env yang sama. Isi `NEXT_PUBLIC_SITE_URL` dengan URL produksi.
7. Di GitHub Secrets, isi `MUARA_SITE_URL` dan `MUARA_CRON_SECRET` untuk sinkron ramalan per jam.
8. Masuk admin di `/admin/masuk`, daftarkan 2FA, buat kelompok, lalu undang ketua. Ketua kemudian mengundang nelayan dari `/kelompok`.

`npm run data:build` menghitung ulang semua data turunan (klimatologi, backtest, validasi satelit) dari folder `dataset/` dengan mesin yang sama.

## Sumber data dan atribusi

- **Data gelombang:** Open-Meteo.com (CC BY 4.0). ERA5-Ocean dipakai untuk arsip 2016–2026.
- **Prediksi pasang surut:** BIG (SRGI).
- **Batimetri:** BATNAS, BIG.
- **Citra satelit:** Contains modified Copernicus Sentinel data 2022–2026.
- **Peringatan dini:** Sumber: BMKG. Saat ini dimasukkan manual oleh admin dengan tautan ke halaman resmi, sampai izin integrasi tertulis keluar.
- **Peta dasar:** OpenFreeMap, © kontributor OpenStreetMap.
- **Data kecelakaan dan jukung:** paper Untirta (2019) dan berita lokal yang ditautkan di halaman Bukti.
