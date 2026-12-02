/**
 * MUARA-PIE · scripts/seed-pasut-big.ts
 * Seeding prediksi pasang surut BIG SRGI ke tabel public.pasut_big.
 *
 *   npm run seed:pasut -- --dry-run      # validasi saja, tanpa menulis DB
 *   npm run seed:pasut                   # validasi + upsert + verifikasi
 *   npm run seed:pasut -- --file dataset/srgi_pasut_pred/elevation_xxx.txt   # file tertentu saja
 *
 * Alur & alasan:
 *   1. Baca SEMUA dataset/srgi_pasut_pred/elevation_*.txt (file baru, mis. Feb 2027,
 *      otomatis ikut tanpa ubah kode).
 *   2. Validasi per file: header WAJIB menyatakan "(UTC)", stasiun = Puger, jam bulat,
 *      elevasi -3..3 m. Satu baris rusak = seluruh seeding dibatalkan (fail fast).
 *   3. Deduplikasi antar-file: duplikat identik dibuang; duplikat berbeda nilai = galat.
 *   4. Cek kontinuitas per jam & titik kalibrasi zona waktu (05:00 WIB 25 Sep 2025 ≈ -1,11 m).
 *   5. Upsert per batch (idempoten: dijalankan ulang tidak menggandakan data).
 *   6. Verifikasi ulang dari DB (jumlah baris & titik kalibrasi), catat ke audit_log.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import {
  GalatSrgi,
  cariCelah,
  cekKalibrasiUtc,
  gabungkan,
  keWib,
  parseSrgi,
  potong,
  KALIBRASI,
  type HasilParse,
} from './lib/srgi';

const DIR_DEFAULT = 'dataset/srgi_pasut_pred';
const UKURAN_BATCH = 2000;
const MAKS_PERCOBAAN = 3;
/** Hari final lomba + 72 jam: 27 Jan 2027 00:00 WIB s.d. 30 Jan 2027 00:00 WIB */
const BATAS_FINAL_UTC_MS = Date.UTC(2027, 0, 29, 17, 0, 0);

function gagal(pesan: string): never {
  console.error(`\n❌ ${pesan}`);
  process.exit(1);
}

function argumen() {
  const args = process.argv.slice(2);
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--file' && args[i + 1]) files.push(args[++i]!);
  }
  return { dryRun: args.includes('--dry-run'), files };
}

function daftarFile(eksplisit: string[]): string[] {
  if (eksplisit.length > 0) return eksplisit.map((f) => resolve(f));
  const dir = resolve(DIR_DEFAULT);
  const files = readdirSync(dir)
    .filter((f) => /^elevation_.*\.txt$/.test(f))
    .sort()
    .map((f) => join(dir, f));
  if (files.length === 0) gagal(`Tidak ada file elevation_*.txt di ${dir}`);
  return files;
}

const tunggu = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main(): Promise<void> {
  const { dryRun, files: fileArg } = argumen();
  const files = daftarFile(fileArg);
  const t0 = Date.now();

  // ---------- 1–2. Parse & validasi ----------
  console.log(`📄 Membaca ${files.length} file SRGI:`);
  const hasil: HasilParse[] = [];
  for (const f of files) {
    try {
      const h = parseSrgi(readFileSync(f, 'utf8'), basename(f));
      hasil.push(h);
      const a = h.baris[0]!.waktuUtcMs;
      const b = h.baris[h.baris.length - 1]!.waktuUtcMs;
      console.log(`   ✅ ${h.namaFile}: ${h.baris.length} baris (header ${h.barisHeader} baris, UTC) ` +
        `${new Date(a).toISOString().slice(0, 13)}Z → ${new Date(b).toISOString().slice(0, 13)}Z`);
    } catch (e) {
      gagal(e instanceof GalatSrgi ? e.message : `Gagal membaca ${f}: ${String(e)}`);
    }
  }

  // ---------- 3. Deduplikasi ----------
  let gabung;
  try {
    gabung = gabungkan(hasil);
  } catch (e) {
    gagal(e instanceof GalatSrgi ? e.message : String(e));
  }
  const { seri, duplikatIdentik } = gabung;
  const awal = seri[0]!.waktuUtcMs;
  const akhir = seri[seri.length - 1]!.waktuUtcMs;
  console.log(`\n🔗 Gabungan: ${seri.length} jam unik, ${duplikatIdentik} duplikat identik dibuang`);
  console.log(`   Rentang: ${new Date(awal).toISOString()} → ${new Date(akhir).toISOString()}`);
  console.log(`            (${keWib(awal)} → ${keWib(akhir)})`);

  // ---------- 4. Kontinuitas & kalibrasi zona waktu ----------
  const celah = cariCelah(seri);
  if (celah.length > 0) {
    console.log(`   ⚠️  ${celah.length} celah data (jam di celah akan memakai fallback Open-Meteo):`);
    for (const c of celah.slice(0, 5)) {
      console.log(`      ${new Date(c.dariMs).toISOString()} → ${new Date(c.sampaiMs).toISOString()} (${c.jamHilang} jam hilang)`);
    }
  } else {
    console.log('   ✅ Kontinu per jam, tanpa celah');
  }

  const kal = cekKalibrasiUtc(seri);
  if (kal.tersedia) {
    console.log(`\n🧭 Kalibrasi zona waktu (25 Sep 2025 05:00 WIB, riset: ≈ ${KALIBRASI.elevasiM} m):`);
    console.log(`   tafsir UTC → ${kal.nilaiUtc?.toFixed(3)} m   |   tafsir WIB → ${kal.nilaiWib?.toFixed(3)} m`);
    if (!kal.lulus) gagal('Titik kalibrasi tidak cocok dengan tafsiran UTC. Periksa zona waktu file!');
    console.log('   ✅ Cocok dengan tafsiran UTC');
  } else {
    console.log('\nℹ️  Titik kalibrasi 25 Sep 2025 di luar rentang file; dilewati (header UTC tetap diwajibkan).');
  }

  if (akhir < BATAS_FINAL_UTC_MS) {
    const jamKurang = (BATAS_FINAL_UTC_MS - akhir) / 3_600_000;
    console.log(`\n⚠️  Data berakhir ${keWib(akhir)}. Untuk demo final (27 Jan 2027 + 72 jam) masih kurang ${jamKurang} jam:`);
    console.log('    jam-jam itu otomatis memakai muka laut Open-Meteo terkoreksi (-0,46 m).');
    console.log('    Saran: unduh prediksi Feb–Mar 2027 dari SRGI ke folder yang sama lalu jalankan ulang.');
  }

  if (dryRun) {
    console.log(`\n🧪 --dry-run: tidak ada yang ditulis ke database. (${Date.now() - t0} ms)`);
    return;
  }

  // ---------- 5. Upsert per batch ----------
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) gagal('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY belum diisi di .env.local');

  // import dinamis: mode --dry-run tidak butuh supabase-js maupun kredensial
  const { createClient } = await import('@supabase/supabase-js');
  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  const baris = seri.map((b) => ({
    waktu_utc: new Date(b.waktuUtcMs).toISOString(),
    elevasi_msl_m: b.elevasiM,
    sumber_file: b.sumberFile,
  }));
  const batches = potong(baris, UKURAN_BATCH);
  console.log(`\n⬆️  Upsert ${baris.length} baris dalam ${batches.length} batch @${UKURAN_BATCH}...`);

  for (const [i, batch] of batches.entries()) {
    for (let coba = 1; ; coba++) {
      const { error } = await db.from('pasut_big').upsert(batch, { onConflict: 'waktu_utc' });
      if (!error) break;
      if (coba >= MAKS_PERCOBAAN) gagal(`Batch ${i + 1}/${batches.length} gagal: ${error.message}`);
      console.log(`   ↻ batch ${i + 1} percobaan ${coba} gagal (${error.message}), ulang...`);
      await tunggu(1000 * coba);
    }
    if ((i + 1) % 10 === 0 || i === batches.length - 1) {
      console.log(`   ${i + 1}/${batches.length} batch (${Math.min((i + 1) * UKURAN_BATCH, baris.length)} baris)`);
    }
  }

  // ---------- 6. Verifikasi dari database ----------
  const { count, error: errCount } = await db
    .from('pasut_big')
    .select('waktu_utc', { count: 'exact', head: true })
    .gte('waktu_utc', baris[0]!.waktu_utc)
    .lte('waktu_utc', baris[baris.length - 1]!.waktu_utc);
  if (errCount) gagal(`Verifikasi jumlah gagal: ${errCount.message}`);
  if (count !== baris.length) gagal(`Jumlah baris di DB (${count}) ≠ jumlah sumber (${baris.length})`);
  console.log(`\n✅ Verifikasi: ${count} baris di DB = ${baris.length} baris sumber`);

  if (kal.tersedia) {
    const { data, error } = await db
      .from('pasut_big')
      .select('elevasi_msl_m')
      .eq('waktu_utc', new Date(KALIBRASI.waktuUtcMs).toISOString())
      .single();
    if (error) gagal(`Verifikasi kalibrasi gagal: ${error.message}`);
    const nilai = Number(data.elevasi_msl_m);
    if (Math.abs(nilai - KALIBRASI.elevasiM) > KALIBRASI.toleransiM) gagal(`Titik kalibrasi di DB = ${nilai}`);
    console.log(`✅ Titik kalibrasi di DB: 2025-09-24T22:00Z = ${nilai} m`);
  }

  const { error: errAudit } = await db.from('audit_log').insert({
    aktor_peran: 'skrip',
    aksi: 'pasut_big.seed',
    tabel: 'pasut_big',
    data_baru: {
      jumlah_baris: baris.length,
      duplikat_identik: duplikatIdentik,
      celah: celah.length,
      rentang_utc: [baris[0]!.waktu_utc, baris[baris.length - 1]!.waktu_utc],
      file: hasil.map((h) => h.namaFile),
    },
    alasan: 'Seeding prediksi pasut BIG SRGI (timestamp UTC, datum MSL BIG)',
  });
  if (errAudit) console.log(`⚠️  Gagal menulis audit_log: ${errAudit.message}`);

  console.log(`\n🎉 Selesai dalam ${((Date.now() - t0) / 1000).toFixed(1)} detik`);
}

main().catch((e: unknown) => gagal(e instanceof Error ? e.message : String(e)));
