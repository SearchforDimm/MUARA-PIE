/**
 * Pengambil ramalan gelombang Open-Meteo Marine (titik lepas pantai Puger).
 * Urutan: MFWAM (MeteoFrance Wave) → cadangan ECMWF WAM.
 * Atribusi wajib: "Data gelombang: Open-Meteo.com (CC BY 4.0)".
 */
export const TITIK_MODEL = { lat: -8.5413, lon: 113.44798 } as const;
export const TITIK_MUARA = { lat: -8.3874, lon: 113.4766 } as const;

export type ModelGelombang = 'meteofrance_wave' | 'ecmwf_wam';

export interface BarisMarine {
  waktu_utc: string;
  model: ModelGelombang;
  wave_height_m: number;
  wave_period_s: number | null;
  wave_direction_deg: number | null;
  swell_wave_height_m: number | null;
  swell_wave_period_s: number | null;
  swell_wave_direction_deg: number | null;
  sea_level_raw_m: number | null;
}

const VARIABEL = [
  'wave_height',
  'wave_period',
  'wave_direction',
  'swell_wave_height',
  'swell_wave_period',
  'swell_wave_direction',
  'sea_level_height_msl',
] as const;

export function urlOpenMeteo(model: ModelGelombang, jamKeDepan = 78, jamLalu = 3): string {
  const q = new URLSearchParams({
    latitude: String(TITIK_MODEL.lat),
    longitude: String(TITIK_MODEL.lon),
    hourly: VARIABEL.join(','),
    models: model,
    timeformat: 'unixtime',
    timezone: 'GMT',
    past_hours: String(jamLalu),
    forecast_hours: String(jamKeDepan),
    cell_selection: 'sea',
  });
  return `https://marine-api.open-meteo.com/v1/marine?${q}`;
}

const angkaAtauNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Ambil kolom; Open-Meteo kadang memberi akhiran _<model> pada nama variabel. */
function kolom(hourly: Record<string, unknown>, nama: string, model: string): unknown[] {
  const a = hourly[nama] ?? hourly[`${nama}_${model}`];
  return Array.isArray(a) ? a : [];
}

/** Ubah JSON Open-Meteo menjadi baris per jam. Baris tanpa tinggi ombak dibuang. */
export function parseOpenMeteo(json: unknown, model: ModelGelombang): BarisMarine[] {
  const hourly = (json as { hourly?: Record<string, unknown> })?.hourly;
  if (!hourly) throw new Error('Respons Open-Meteo tanpa "hourly"');
  const waktu = kolom(hourly, 'time', model);
  const tinggi = kolom(hourly, 'wave_height', model);
  const periode = kolom(hourly, 'wave_period', model);
  const arah = kolom(hourly, 'wave_direction', model);
  const swH = kolom(hourly, 'swell_wave_height', model);
  const swT = kolom(hourly, 'swell_wave_period', model);
  const swA = kolom(hourly, 'swell_wave_direction', model);
  const muka = kolom(hourly, 'sea_level_height_msl', model);
  const hasil: BarisMarine[] = [];
  for (let i = 0; i < waktu.length; i++) {
    const t = waktu[i];
    const detik = typeof t === 'number' ? t : Date.parse(`${String(t)}Z`) / 1000;
    const h = angkaAtauNull(tinggi[i]);
    if (!Number.isFinite(detik) || h == null) continue;
    hasil.push({
      waktu_utc: new Date(detik * 1000).toISOString(),
      model,
      wave_height_m: h,
      wave_period_s: angkaAtauNull(periode[i]),
      wave_direction_deg: angkaAtauNull(arah[i]),
      swell_wave_height_m: angkaAtauNull(swH[i]),
      swell_wave_period_s: angkaAtauNull(swT[i]),
      swell_wave_direction_deg: angkaAtauNull(swA[i]),
      sea_level_raw_m: angkaAtauNull(muka[i]),
    });
  }
  return hasil;
}

export interface HasilAmbil {
  baris: BarisMarine[];
  model: ModelGelombang;
  status: 'success' | 'fallback_ecmwf';
  galat: string[];
}

/**
 * Ambil ramalan dengan cadangan. `revalidate` (detik) memakai cache fetch Next
 * supaya halaman publik tidak memanggil API pada setiap kunjungan.
 */
export async function ambilRamalanOpenMeteo(revalidate: number | false = 1800): Promise<HasilAmbil> {
  const galat: string[] = [];
  // Hanya untuk uji lokal tanpa internet: berkas JSON berformat respons Open-Meteo.
  if (process.env.OPENMETEO_FIXTURE && process.env.NODE_ENV !== 'production') {
    const { readFile } = await import('node:fs/promises');
    const baris = parseOpenMeteo(JSON.parse(await readFile(process.env.OPENMETEO_FIXTURE, 'utf8')), 'meteofrance_wave');
    return { baris, model: 'meteofrance_wave', status: 'success', galat };
  }
  for (const model of ['meteofrance_wave', 'ecmwf_wam'] as const) {
    try {
      const res = await fetch(urlOpenMeteo(model), {
        ...(revalidate === false ? { cache: 'no-store' as const } : { next: { revalidate } }),
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const baris = parseOpenMeteo(await res.json(), model).filter((b) => b.wave_period_s != null);
      if (baris.length < 24) throw new Error(`hanya ${baris.length} jam berisi data`);
      return { baris, model, status: model === 'meteofrance_wave' ? 'success' : 'fallback_ecmwf', galat };
    } catch (e) {
      galat.push(`${model}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(`Semua sumber gelombang gagal (${galat.join('; ')})`);
}
