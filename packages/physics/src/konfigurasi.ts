/**
 * Konfigurasi skenario. Bentuknya sama dengan kolom `parameter` di tabel
 * `skenario_versi` (Supabase), jadi versi aktif dari database bisa langsung dipakai.
 */
export interface ParameterSkenario {
  /** kedalaman celah terhadap MSL BIG (m), dihitung sebagai rentang karena tidak diketahui pasti */
  kedalaman_celah_m: number[];
  /** indeks pecah γ (H_pecah = γ·h) */
  gamma: number[];
  /** laju arus keluar Sungai Besini (m/s), opsional. Tidak ada = [0] */
  arus_sungai_ms?: number[];
  /** arah hadap muara (derajat kompas, garis normal ke laut) */
  arah_hadap_muara_deg?: number;
  /** koreksi muka laut Open-Meteo ke MSL BIG (m) */
  koreksi_muka_laut_openmeteo_m?: number;
  [lain: string]: unknown;
}

export const ARAH_HADAP_MUARA_DEG = 230;

/** Skenario v1 (sama persis dengan supabase/seed.sql). */
export const SKENARIO_BAWAAN: ParameterSkenario = {
  kedalaman_celah_m: [2.0, 2.5, 3.0, 3.5],
  gamma: [0.6, 0.7, 0.8, 0.9],
  arah_hadap_muara_deg: ARAH_HADAP_MUARA_DEG,
  koreksi_muka_laut_openmeteo_m: -0.46,
};

/** Validasi longgar (sama dengan RPC buat_skenario_versi) + nilai bawaan. */
export function normalisasiSkenario(p: Partial<ParameterSkenario> | null | undefined): ParameterSkenario {
  const angka = (v: unknown, min: number, maks: number): number[] | null => {
    if (!Array.isArray(v) || v.length === 0) return null;
    const hasil = v.map(Number);
    if (hasil.some((x) => !Number.isFinite(x) || x < min || x > maks)) return null;
    return [...new Set(hasil)].sort((a, b) => a - b);
  };
  const kedalaman = angka(p?.kedalaman_celah_m, 0.5, 10) ?? SKENARIO_BAWAAN.kedalaman_celah_m;
  const gamma = angka(p?.gamma, 0.3, 1.5) ?? SKENARIO_BAWAAN.gamma;
  const arus = angka(p?.arus_sungai_ms, 0, 3) ?? [0];
  const arah = Number(p?.arah_hadap_muara_deg);
  return {
    ...(p ?? {}),
    kedalaman_celah_m: kedalaman,
    gamma,
    arus_sungai_ms: arus,
    arah_hadap_muara_deg: Number.isFinite(arah) ? arah : ARAH_HADAP_MUARA_DEG,
    koreksi_muka_laut_openmeteo_m: Number.isFinite(Number(p?.koreksi_muka_laut_openmeteo_m))
      ? Number(p?.koreksi_muka_laut_openmeteo_m)
      : -0.46,
  };
}

export function jumlahSkenario(p: ParameterSkenario): number {
  return p.kedalaman_celah_m.length * p.gamma.length * (p.arus_sungai_ms?.length ?? 1);
}
