/**
 * MUARA-PIE · scripts/build-data.ts
 * Membangun data turunan untuk aplikasi dari folder dataset/ (data asli):
 *   apps/web/src/data/klimatologi.json  kuantil keganasan per bulan (ERA5-Ocean + pasut BIG 2016–2026)
 *   apps/web/src/data/transek.json      profil BATNAS titik model → muara
 *   apps/web/src/data/pasut.json        prediksi pasut BIG per jam (cadangan bila tabel pasut_big kosong)
 *   apps/web/src/data/backtest.json     kasus kecelakaan, validasi Sentinel-2, ECMWF vs MFWAM
 *
 * Semua angka keganasan dihitung oleh mesin yang SAMA dengan aplikasi (@muara/physics).
 * Jalankan:  npm run data:build
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  hitungJam,
  kuantilDari,
  normalisasiSkenario,
  persentilDari,
  rasioMedianCepat,
  SKENARIO_BAWAAN,
  type InputJam,
} from '../packages/physics/src/index';

const AKAR = join(import.meta.dirname, '..');
const DATASET = join(AKAR, 'dataset');
const KELUAR = join(AKAR, 'apps', 'web', 'src', 'data');
mkdirSync(KELUAR, { recursive: true });

const JAM = 3600_000;
const bulat = (x: number, n = 3) => Math.round(x * 10 ** n) / 10 ** n;

// ---------------------------------------------------------------- CSV sederhana
function parseCsv(teks: string): Record<string, string>[] {
  const baris: string[][] = [];
  let sel = '';
  let kini: string[] = [];
  let kutip = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) {
      if (c === '"' && teks[i + 1] === '"') {
        sel += '"';
        i++;
      } else if (c === '"') kutip = false;
      else sel += c;
    } else if (c === '"') kutip = true;
    else if (c === ',') {
      kini.push(sel);
      sel = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && teks[i + 1] === '\n') i++;
      kini.push(sel);
      baris.push(kini);
      kini = [];
      sel = '';
    } else sel += c;
  }
  if (sel || kini.length) {
    kini.push(sel);
    baris.push(kini);
  }
  const [kepala, ...isi] = baris.filter((b) => b.length > 1 || b[0] !== '');
  return isi.map((b) => Object.fromEntries(kepala.map((k, i) => [k.trim(), (b[i] ?? '').trim()])));
}

const num = (s: string | undefined): number | null => {
  if (s == null || s === '' || /nan/i.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};

// ---------------------------------------------------------------- Pasut BIG (UTC)
const pasut = new Map<number, number>();
for (const f of ['elevation_1795506778_2016.txt', 'elevation_1795506870_2017-2027.txt', 'elevation_1795507390_2027_jan.txt']) {
  const teks = readFileSync(join(DATASET, 'srgi_pasut_pred', f), 'utf8');
  for (const l of teks.split('\n')) {
    const m = l.match(/^\s*-?\d+\.\d+\s+\d+\.\d+\s+(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):\d{2}\s+(-?\d+\.\d+)/);
    if (m) pasut.set(Date.parse(`${m[1]}T${m[2]}:${m[3]}:00Z`), Number(m[4]));
  }
}
const waktuPasut = [...pasut.keys()].sort((a, b) => a - b);
console.log(`pasut BIG: ${pasut.size} jam, ${new Date(waktuPasut[0]).toISOString()} … ${new Date(waktuPasut.at(-1)!).toISOString()}`);

// ---------------------------------------------------------------- ERA5-Ocean (waktu WIB)
function bacaOpenMeteo(file: string): Record<string, string>[] {
  const teks = readFileSync(file, 'utf8');
  const idx = teks.indexOf('\ntime,');
  return parseCsv(teks.slice(idx + 1));
}
const wibKeUtc = (t: string) => Date.parse(`${t}:00+07:00`);

interface BarisGelombang {
  t: number;
  hs: number;
  tm: number;
  tp: number | null;
  arah: number | null;
}
const era5: BarisGelombang[] = [];
for (const r of bacaOpenMeteo(join(DATASET, 'openmeteo', 'open-meteo-8.50S113.50E0m_2016-2026.csv'))) {
  const hs = num(r['wave_height (m)']);
  const tm = num(r['wave_period (s)']);
  if (hs == null || tm == null) continue;
  era5.push({ t: wibKeUtc(r.time), hs, tm, tp: num(r['wave_peak_period (s)']), arah: num(r['wave_direction (°)']) });
}
const era5Map = new Map(era5.map((b) => [b.t, b]));
console.log(`ERA5: ${era5.length} jam, ${new Date(era5[0].t).toISOString()} … ${new Date(era5.at(-1)!.t).toISOString()}`);

const bulanWib = (t: number) => new Date(t + 7 * JAM).getUTCMonth();
const jamWib = (t: number) => new Date(t + 7 * JAM).getUTCHours();

function inputDari(t: number): InputJam | null {
  const g = era5Map.get(t);
  const eta = pasut.get(t);
  if (!g || eta == null) return null;
  return {
    waktu: new Date(t).toISOString(),
    hs: g.hs,
    tm: g.tm,
    arah: g.arah,
    muka_laut: eta,
    sumber_muka_laut: 'pasut_big',
    model: 'era5_ocean',
  };
}

// ---------------------------------------------------------------- Klimatologi
const param = normalisasiSkenario(SKENARIO_BAWAAN);
const rasioPagi: number[][] = Array.from({ length: 12 }, () => []);
const rasioPagiSemua: number[] = [];
const hsSemua: number[][] = Array.from({ length: 12 }, () => []);
const rasioPadaWaktu = new Map<number, number>();
for (const g of era5) {
  hsSemua[bulanWib(g.t)].push(g.hs);
  const eta = pasut.get(g.t);
  if (eta == null) continue;
  const j = jamWib(g.t);
  const r = rasioMedianCepat({ hs: g.hs, tm: g.tm, arah: g.arah, muka_laut: eta }, param);
  rasioPadaWaktu.set(g.t, r);
  if (j >= 4 && j <= 7) {
    rasioPagi[bulanWib(g.t)].push(r);
    rasioPagiSemua.push(r);
  }
}
const klimatologi = {
  sumber:
    'ERA5-Ocean (Open-Meteo, titik −8,5/113,5) + prediksi pasut BIG SRGI (−8,38/113,47), Jan 2016 – Nov 2026. Skenario v1: kedalaman celah 2,0–3,5 m × γ 0,6–0,9.',
  periode: { mulai: new Date(era5[0].t).toISOString(), selesai: new Date(era5.at(-1)!.t).toISOString() },
  rasio_pagi: rasioPagi.map(kuantilDari),
  rasio_pagi_semua_bulan: kuantilDari(rasioPagiSemua),
  hs_semua: hsSemua.map(kuantilDari),
  n_rasio_pagi: rasioPagi.map((x) => x.length),
  n_hs: hsSemua.map((x) => x.length),
};
writeFileSync(join(KELUAR, 'klimatologi.json'), JSON.stringify(klimatologi));
console.log('klimatologi.json: n pagi per bulan', klimatologi.n_rasio_pagi.join(' '));

// ---------------------------------------------------------------- Transek
const transek = parseCsv(readFileSync(join(DATASET, 'batnas', 'transek_profil.csv'), 'utf8')).map((r) => ({
  jarak_m: Number(r.jarak_ke_muara_m),
  lat: Number(r.lat),
  lon: Number(r.lon),
  elevasi_msl_m: Number(r.elevasi_msl_m),
}));
writeFileSync(join(KELUAR, 'transek.json'), JSON.stringify(transek));

// ---------------------------------------------------------------- Pasut cadangan untuk aplikasi
const mulaiCadangan = Date.parse('2026-11-01T00:00:00Z');
const nilaiCadangan: number[] = [];
for (let t = mulaiCadangan; pasut.has(t); t += JAM) nilaiCadangan.push(pasut.get(t)!);
writeFileSync(
  join(KELUAR, 'pasut.json'),
  JSON.stringify({
    sumber: 'Prediksi pasang surut BIG (SRGI), titik −8,38/113,47, datum MSL, per jam (UTC)',
    mulai_utc: new Date(mulaiCadangan).toISOString(),
    elevasi_msl_m: nilaiCadangan,
  }),
);
console.log(`pasut.json: ${nilaiCadangan.length} jam mulai ${new Date(mulaiCadangan).toISOString()}`);

// ---------------------------------------------------------------- Backtest kasus
function deretInput(mulai: number, jam: number): InputJam[] {
  const hasil: InputJam[] = [];
  for (let i = 0; i < jam; i++) {
    const x = inputDari(mulai + i * JAM);
    if (x) hasil.push(x);
  }
  return hasil;
}

const kasusCsv = parseCsv(readFileSync(join(DATASET, 'kecelakaan_puger.csv'), 'utf8'));
const kasus = kasusCsv
  .filter((r) => r.dipakai_backtest === 'ya')
  .map((r) => {
    const t = Date.parse(`${r.tanggal}T${r.jam_dihitung}:00+07:00`);
    const input = inputDari(t)!;
    const hasil = hitungJam(input, param);
    const b = bulanWib(t);
    // replay: 72 jam mulai 00.00 WIB hari kejadian
    const mulaiReplay = Date.parse(`${r.tanggal}T00:00:00+07:00`);
    return {
      id: r.tanggal,
      tanggal: r.tanggal,
      jam_kejadian: r.jam_wib || null,
      jenis_waktu: r.jenis_waktu,
      jam_dihitung_wib: r.jam_dihitung,
      waktu_utc: new Date(t).toISOString(),
      arah: r.arah,
      lokasi: r.lokasi,
      kejadian: r.kejadian,
      korban: r.korban,
      catatan: r.catatan,
      sumber: r.sumber.startsWith('http') ? r.sumber : null,
      input: { hs: input.hs, tm: input.tm, arah: input.arah, muka_laut: input.muka_laut },
      hs_mfwam_m: num(r.hs_mfwam_m),
      jumlah_pecah: hasil.jumlah_pecah,
      jumlah_skenario: hasil.jumlah_skenario,
      rasio_median: hasil.rasio_median,
      H_celah: [hasil.H_celah_min, hasil.H_celah_maks],
      persentil_semua_pagi: bulat(persentilDari(klimatologi.rasio_pagi_semua_bulan, hasil.rasio_median), 1),
      persentil_bulan_sama: bulat(persentilDari(klimatologi.rasio_pagi[b], hasil.rasio_median), 1),
      replay: deretInput(mulaiReplay, 72).map((x) => [x.hs, x.tm, x.arah, x.muka_laut]),
      replay_mulai_utc: new Date(mulaiReplay).toISOString(),
    };
  });
for (const k of kasus) {
  console.log(
    `${k.id} ${k.jam_dihitung_wib}  Hs ${k.input.hs} Tm ${k.input.tm} η ${k.input.muka_laut}  rasio ${k.rasio_median} pecah ${k.jumlah_pecah}/16  P${k.persentil_semua_pagi} / P${k.persentil_bulan_sama}`,
  );
}

// ---------------------------------------------------------------- Validasi Sentinel-2
const sentinel = parseCsv(readFileSync(join(DATASET, 'sentinel_buih.csv'), 'utf8')).map((r) => {
  const t = Date.parse(`${r.tanggal_citra}T10:00:00+07:00`);
  const x = inputDari(t);
  const hasil = x ? hitungJam(x, param) : null;
  return {
    tanggal: r.tanggal_citra,
    dipakai: r.dipakai === 'ya',
    alasan_tidak_dipakai: r.alasan_tidak_dipakai || null,
    lebar_pecah_m: num(r.lebar_pecah_rata_m),
    lebar_titik_m: [num(r.lebar_pecah_T1_m), num(r.lebar_pecah_T2_m), num(r.lebar_pecah_T3_m)],
    fraksi_buih_celah: num(r.fraksi_buih_celah),
    buih_di_celah: r.buih_di_celah || null,
    catatan: r.catatan || null,
    rasio_median: hasil?.rasio_median ?? null,
    jumlah_pecah: hasil?.jumlah_pecah ?? null,
    persentil: hasil ? bulat(persentilDari(klimatologi.rasio_pagi[bulanWib(t)], hasil.rasio_median), 1) : null,
    input: x ? { hs: x.hs, tm: x.tm, arah: x.arah, muka_laut: x.muka_laut } : null,
  };
});

function peringkat(xs: number[]): number[] {
  const urut = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < urut.length; ) {
    let j = i;
    while (j + 1 < urut.length && urut[j + 1][0] === urut[i][0]) j++;
    for (let k = i; k <= j; k++) r[urut[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}
function pearson(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
}
const dipakai = sentinel.filter((s) => s.dipakai && s.lebar_pecah_m != null && s.rasio_median != null);
const spearman = pearson(peringkat(dipakai.map((s) => s.rasio_median!)), peringkat(dipakai.map((s) => s.lebar_pecah_m!)));
console.log(`Sentinel: ${dipakai.length} citra dipakai, Spearman ρ = ${spearman.toFixed(2)}`);

// ---------------------------------------------------------------- ECMWF vs MFWAM 30 hari
const banding = bacaOpenMeteo(join(DATASET, 'openmeteo', 'open-meteo-8.54S113.45E0m_past30.csv'))
  .map((r) => ({
    t: r.time,
    ecmwf: num(r['wave_height_ecmwf_wam (m)']),
    mfwam: num(r['wave_height_meteofrance_wave (m)']),
  }))
  .filter((r): r is { t: string; ecmwf: number; mfwam: number } => r.ecmwf != null && r.mfwam != null);
const selisih = banding.map((b) => Math.abs(b.ecmwf - b.mfwam));
const bandingModel = {
  n_jam: banding.length,
  mulai_wib: banding[0]?.t,
  selesai_wib: banding.at(-1)?.t,
  selisih_rata_m: bulat(selisih.reduce((a, b) => a + b, 0) / selisih.length, 2),
  selisih_maks_m: bulat(Math.max(...selisih), 2),
  korelasi: bulat(pearson(banding.map((b) => b.ecmwf), banding.map((b) => b.mfwam)), 2),
  // seri 3-jaman untuk grafik
  seri: banding.filter((_, i) => i % 3 === 0).map((b) => [b.t, b.ecmwf, b.mfwam]),
};
console.log(`ECMWF vs MFWAM: ${bandingModel.n_jam} jam, selisih rata ${bandingModel.selisih_rata_m} m, r = ${bandingModel.korelasi}`);

// ---------------------------------------------------------------- Distribusi bulanan (untuk grafik musim)
const musim = rasioPagi.map((xs, i) => ({
  bulan: i + 1,
  p50: bulat(kuantilDari(xs)[50] ?? NaN, 2),
  p90: bulat(kuantilDari(xs)[90] ?? NaN, 2),
  hs_p50: bulat(kuantilDari(hsSemua[i])[50] ?? NaN, 2),
}));

writeFileSync(
  join(KELUAR, 'backtest.json'),
  JSON.stringify({
    dibuat: new Date().toISOString(),
    skenario: param,
    kasus,
    sentinel,
    sentinel_ringkas: {
      n_dipakai: dipakai.length,
      n_total: sentinel.length,
      spearman_rho: bulat(spearman, 2),
    },
    banding_model: bandingModel,
    musim,
  }),
);
console.log('backtest.json selesai');
