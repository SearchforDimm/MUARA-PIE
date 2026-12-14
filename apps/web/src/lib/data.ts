import 'server-only';
import { cache } from 'react';
import {
  hitungRamalan,
  normalisasiSkenario,
  SKENARIO_BAWAAN,
  type InputJam,
  type Klimatologi,
  type ParameterSkenario,
  type Ramalan,
  type TitikTransek,
} from '@muara/physics';
import klimatologiJson from '@/data/klimatologi.json';
import transekJson from '@/data/transek.json';
import pasutJson from '@/data/pasut.json';
import backtestJson from '@/data/backtest.json';
import { adaSupabase } from './env';
import { ambilRamalanOpenMeteo, type BarisMarine } from './marine';
import { supabasePublik } from './supabase/admin';

export const klimatologi = klimatologiJson as unknown as Klimatologi & {
  periode: { mulai: string; selesai: string };
  rasio_pagi_semua_bulan: number[];
};
export const transek = transekJson as TitikTransek[];
export type DataBacktest = typeof backtestJson;
export const backtest = backtestJson as DataBacktest;
export type Kasus = DataBacktest['kasus'][number];

const JAM = 3600_000;
export const JUMLAH_JAM = 72;

export interface PeringatanBmkg {
  id: number;
  wilayah: string;
  kategori: string;
  tinggi_min_m: number | null;
  tinggi_max_m: number | null;
  berlaku_mulai: string;
  berlaku_sampai: string;
  sumber: string;
  tautan_sumber: string | null;
  keterangan: string | null;
}

export interface StatusBmkg {
  override: boolean;
  banner: boolean;
  kategori_tertinggi: string | null;
  peringatan: PeringatanBmkg[];
}

export interface MetaKondisi {
  mode: 'langsung' | 'kilas_balik';
  sumber_gelombang: 'cache_database' | 'open_meteo_langsung' | 'era5_arsip';
  model: string;
  diambil_at: string | null;
  sumber_pasut: string;
  skenario_versi: number | null;
  skenario: ParameterSkenario;
  bmkg: StatusBmkg;
  catatan: string[];
  kasus?: Kasus;
}

export type HasilKondisi =
  | { ok: true; ramalan: Ramalan; meta: MetaKondisi }
  | { ok: false; pesan: string; meta: Partial<MetaKondisi> };

const BMKG_KOSONG: StatusBmkg = { override: false, banner: false, kategori_tertinggi: null, peringatan: [] };

/** Skenario aktif dari database; jatuh ke v1 bawaan bila tidak tersedia. */
export const ambilSkenarioAktif = cache(async (): Promise<{ versi: number | null; parameter: ParameterSkenario }> => {
  if (!adaSupabase()) return { versi: null, parameter: normalisasiSkenario(SKENARIO_BAWAAN) };
  try {
    const { data, error } = await supabasePublik()
      .from('skenario_versi')
      .select('versi, parameter')
      .eq('aktif', true)
      .maybeSingle();
    if (error || !data) throw error ?? new Error('tidak ada versi aktif');
    return { versi: data.versi as number, parameter: normalisasiSkenario(data.parameter as ParameterSkenario) };
  } catch {
    return { versi: null, parameter: normalisasiSkenario(SKENARIO_BAWAAN) };
  }
});

export const ambilStatusBmkg = cache(async (): Promise<StatusBmkg> => {
  if (!adaSupabase()) return BMKG_KOSONG;
  try {
    const { data, error } = await supabasePublik().from('v_bmkg_status').select('*').maybeSingle();
    if (error || !data) throw error;
    return {
      override: !!data.bmkg_override_active,
      banner: !!data.bmkg_banner_active,
      kategori_tertinggi: data.kategori_tertinggi ?? null,
      peringatan: (data.peringatan_aktif ?? []) as PeringatanBmkg[],
    };
  } catch {
    return BMKG_KOSONG;
  }
});

/** Pasut BIG cadangan (file dibundel). */
function pasutCadangan(t: number): number | null {
  const mulai = Date.parse(pasutJson.mulai_utc);
  const i = Math.round((t - mulai) / JAM);
  const v = pasutJson.elevasi_msl_m[i];
  return i >= 0 && typeof v === 'number' ? v : null;
}

async function pasutDatabase(mulai: number, selesai: number): Promise<Map<number, number>> {
  const peta = new Map<number, number>();
  if (!adaSupabase()) return peta;
  try {
    const { data } = await supabasePublik()
      .from('pasut_big')
      .select('waktu_utc, elevasi_msl_m')
      .gte('waktu_utc', new Date(mulai).toISOString())
      .lt('waktu_utc', new Date(selesai).toISOString())
      .order('waktu_utc');
    for (const r of data ?? []) peta.set(Date.parse(r.waktu_utc), Number(r.elevasi_msl_m));
  } catch {
    /* jatuh ke cadangan */
  }
  return peta;
}

async function gelombangDatabase(mulai: number): Promise<{ baris: BarisMarine[]; diambil_at: string | null }> {
  if (!adaSupabase()) return { baris: [], diambil_at: null };
  try {
    const { data } = await supabasePublik()
      .from('ramalan_gelombang')
      .select(
        'waktu_utc, model, wave_height_m, wave_period_s, wave_direction_deg, swell_wave_height_m, swell_wave_period_s, swell_wave_direction_deg, sea_level_raw_m, diambil_at',
      )
      .gte('waktu_utc', new Date(mulai).toISOString())
      .lt('waktu_utc', new Date(mulai + JUMLAH_JAM * JAM).toISOString())
      .order('waktu_utc');
    const baris = (data ?? []).map((r) => ({ ...r, waktu_utc: new Date(r.waktu_utc).toISOString() })) as (BarisMarine & {
      diambil_at: string;
    })[];
    const terbaru = baris.reduce<string | null>((a, r) => (!a || r.diambil_at > a ? r.diambil_at : a), null);
    return { baris, diambil_at: terbaru };
  } catch {
    return { baris: [], diambil_at: null };
  }
}

/** Gabungkan gelombang + pasut menjadi input mesin. */
function susunInput(
  baris: BarisMarine[],
  mulai: number,
  pasutDb: Map<number, number>,
  koreksi: number,
): { input: InputJam[]; sumberPasut: Set<string> } {
  const sumberPasut = new Set<string>();
  const input: InputJam[] = [];
  const perJam = new Map(baris.map((b) => [Date.parse(b.waktu_utc), b]));
  for (let i = 0; i < JUMLAH_JAM; i++) {
    const t = mulai + i * JAM;
    const b = perJam.get(t);
    if (!b || b.wave_period_s == null) continue;
    let muka = pasutDb.get(t) ?? pasutCadangan(t);
    let sumber: InputJam['sumber_muka_laut'] = 'pasut_big';
    if (muka == null && b.sea_level_raw_m != null) {
      muka = b.sea_level_raw_m + koreksi;
      sumber = 'openmeteo_koreksi';
    }
    if (muka == null) {
      muka = 0;
      sumber = 'tidak_ada';
    }
    sumberPasut.add(sumber);
    input.push({
      waktu: new Date(t).toISOString(),
      hs: b.wave_height_m,
      tm: b.wave_period_s,
      arah: b.wave_direction_deg,
      muka_laut: Math.round(muka * 1000) / 1000,
      sumber_muka_laut: sumber,
      model: b.model,
      swell_h: b.swell_wave_height_m,
      swell_t: b.swell_wave_period_s,
      swell_arah: b.swell_wave_direction_deg,
    });
  }
  return { input, sumberPasut };
}

const NAMA_SUMBER_PASUT: Record<string, string> = {
  pasut_big: 'Prediksi pasut BIG (SRGI)',
  openmeteo_koreksi: 'Muka laut Open-Meteo dikoreksi −0,46 m ke MSL BIG',
  tidak_ada: 'Tidak ada data muka laut (dianggap 0 m)',
};

/** Kondisi 72 jam ke depan dari data langsung. */
export const ambilKondisi = cache(async (): Promise<HasilKondisi> => {
  const sekarang = Date.now();
  const mulai = Math.floor(sekarang / JAM) * JAM;
  const [skenario, bmkg] = await Promise.all([ambilSkenarioAktif(), ambilStatusBmkg()]);
  const catatan: string[] = [];

  let baris: BarisMarine[] = [];
  let sumber: MetaKondisi['sumber_gelombang'] = 'cache_database';
  let diambil: string | null = null;

  const db = await gelombangDatabase(mulai);
  const segar = db.diambil_at && sekarang - Date.parse(db.diambil_at) < 3 * JAM;
  if (db.baris.length >= 48 && segar) {
    baris = db.baris;
    diambil = db.diambil_at;
  } else {
    try {
      const r = await ambilRamalanOpenMeteo();
      baris = r.baris;
      sumber = 'open_meteo_langsung';
      diambil = new Date(sekarang).toISOString();
      if (r.status === 'fallback_ecmwf') catatan.push('MFWAM tidak tersedia, memakai ECMWF WAM sebagai cadangan.');
    } catch (e) {
      if (db.baris.length) {
        baris = db.baris;
        diambil = db.diambil_at;
        catatan.push('Sumber gelombang sedang tidak bisa dihubungi. Menampilkan ramalan terakhir yang tersimpan.');
      } else {
        return {
          ok: false,
          pesan:
            'Ramalan gelombang belum bisa diambil dari Open-Meteo, dan belum ada ramalan tersimpan. Coba muat ulang beberapa menit lagi.',
          meta: { bmkg, skenario: skenario.parameter, catatan: [e instanceof Error ? e.message : String(e)] },
        };
      }
    }
  }

  const pasutDb = await pasutDatabase(mulai, mulai + JUMLAH_JAM * JAM);
  const { input, sumberPasut } = susunInput(baris, mulai, pasutDb, skenario.parameter.koreksi_muka_laut_openmeteo_m ?? -0.46);
  if (input.length < 6) {
    return {
      ok: false,
      pesan: 'Data ramalan untuk jam-jam ke depan belum lengkap. Coba lagi sebentar lagi.',
      meta: { bmkg, skenario: skenario.parameter, catatan },
    };
  }
  if (sumberPasut.has('tidak_ada')) catatan.push('Sebagian jam tidak punya data muka laut, sehingga dianggap 0 m (MSL).');

  const KATEGORI_OVERRIDE = ['tinggi', 'sangat_tinggi', 'ekstrem', 'sangat_ekstrem'];
  const jendelaBmkg = bmkg.peringatan
    .filter((p) => KATEGORI_OVERRIDE.includes(p.kategori))
    .map((p) => [Date.parse(p.berlaku_mulai), Date.parse(p.berlaku_sampai)] as const);
  const bmkgPada = (w: string) => {
    const t = Date.parse(w);
    return jendelaBmkg.some(([a, b]) => t >= a && t < b);
  };
  const ramalan = hitungRamalan(input, klimatologi, skenario.parameter, { transek, bmkgOverride: bmkgPada });
  return {
    ok: true,
    ramalan,
    meta: {
      mode: 'langsung',
      sumber_gelombang: sumber,
      model: input[0].model ?? 'meteofrance_wave',
      diambil_at: diambil,
      sumber_pasut: [...sumberPasut].map((s) => NAMA_SUMBER_PASUT[s]).join(' + '),
      skenario_versi: skenario.versi,
      skenario: skenario.parameter,
      bmkg,
      catatan,
    },
  };
});

/** Kilas balik: kondisi pada hari kecelakaan, dihitung ulang dari ERA5 + pasut BIG. */
export const ambilKilasBalik = cache(async (id: string): Promise<HasilKondisi | null> => {
  const kasus = backtest.kasus.find((k) => k.id === id);
  if (!kasus) return null;
  const skenario = await ambilSkenarioAktif();
  const mulai = Date.parse(kasus.replay_mulai_utc);
  const input: InputJam[] = kasus.replay.map(([hs, tm, arah, muka], i) => ({
    waktu: new Date(mulai + i * JAM).toISOString(),
    hs: hs as number,
    tm: tm as number,
    arah: arah as number | null,
    muka_laut: muka as number,
    sumber_muka_laut: 'pasut_big',
    model: 'era5_ocean',
  }));
  const ramalan = hitungRamalan(input, klimatologi, skenario.parameter, { transek });
  return {
    ok: true,
    ramalan,
    meta: {
      mode: 'kilas_balik',
      sumber_gelombang: 'era5_arsip',
      model: 'era5_ocean',
      diambil_at: null,
      sumber_pasut: NAMA_SUMBER_PASUT.pasut_big,
      skenario_versi: skenario.versi,
      skenario: skenario.parameter,
      bmkg: BMKG_KOSONG,
      catatan: ['Kilas balik memakai arsip ERA5-Ocean (resolusi 0,5°), bukan ramalan yang tersedia saat itu.'],
      kasus,
    },
  };
});

export async function ambilKondisiAtauKilasBalik(replay?: string | null): Promise<HasilKondisi> {
  if (replay) {
    const kb = await ambilKilasBalik(replay);
    if (kb) return kb;
  }
  return ambilKondisi();
}
