/**
 * Ensemble skenario per jam: kedalaman celah × γ × arus sungai.
 *
 * Untuk setiap skenario, gelombang lepas pantai (Hs, periode rata-rata Tm, arah)
 * dibawa ke mulut celah dengan kedalaman total h = d + η (η = muka laut thd MSL BIG):
 *   H_celah_bebas = Hs · Ks(h) · Kr(h) · faktor_arus
 *   rasio         = H_celah_bebas / (γ · h)        (≥ 1 → ombak pecah di celah)
 *   H_celah       = min(H_celah_bebas, γ · h)      (tinggi yang masih mungkin bertahan)
 * Shoaling tanpa disipasi: `rasio` adalah INDIKATOR seberapa jauh ombak melewati batas pecah,
 * bukan tinggi ombak sebenarnya setelah pecah.
 */
import { jumlahSkenario, normalisasiSkenario, type ParameterSkenario } from './konfigurasi';
import { koefisienShoaling, pengaruhArus, refraksi, sudutDatang } from './transformasi';
import { jarakMulaiPecah, profilDenganCelah, type ProfilKedalaman, type TitikTransek } from './transek';

export interface InputJam {
  /** ISO-8601 UTC */
  waktu: string;
  /** tinggi gelombang signifikan lepas pantai (m) */
  hs: number;
  /** periode gelombang rata-rata (s) */
  tm: number;
  /** arah datang gelombang (derajat kompas, "dari"), null = dianggap tegak lurus muara */
  arah: number | null;
  /** muka laut terhadap MSL BIG (m) */
  muka_laut: number;
  sumber_muka_laut?: 'pasut_big' | 'openmeteo_koreksi' | 'tidak_ada';
  model?: string;
  /** swell (opsional, hanya ditampilkan) */
  swell_h?: number | null;
  swell_t?: number | null;
  swell_arah?: number | null;
}

/** Rasio dibatasi agar tetap angka terhingga di JSON (gelombang terblokir arus). */
export const RASIO_MAKS = 9.99;
/** Kedalaman minimum yang dihitung (m): celah hampir kering. */
export const KEDALAMAN_MIN_M = 0.2;

export interface HasilSkenario {
  d: number;
  gamma: number;
  arus: number;
  /** kedalaman total di celah (m) */
  h: number;
  H_celah_bebas: number;
  H_celah: number;
  rasio: number;
  pecah: boolean;
  /** jarak ombak mulai pecah dari muara (m), hanya jika transek diberikan */
  jarak_pecah_m?: number | null;
}

export interface HasilJam {
  waktu: string;
  input: InputJam;
  theta0: number;
  Ks_median: number;
  Kr_median: number;
  skenario: HasilSkenario[];
  jumlah_skenario: number;
  jumlah_pecah: number;
  rasio_min: number;
  rasio_median: number;
  rasio_maks: number;
  H_celah_min: number;
  H_celah_median: number;
  H_celah_maks: number;
  /** jarak mulai pecah median/min/maks (m dari muara), null = tidak pecah */
  jarak_pecah?: { median: number | null; terdekat: number | null; terjauh: number | null };
}

export function median(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : 0.5 * (s[m - 1] + s[m]);
}

const bulat = (x: number, n = 3) => Math.round(x * 10 ** n) / 10 ** n;

export interface OpsiEnsemble {
  /** profil transek BATNAS: jika ada, hitung juga jarak ombak mulai pecah */
  transek?: TitikTransek[];
}

/** Cache profil per kedalaman celah (profil tidak bergantung jam). */
const cacheProfil = new WeakMap<TitikTransek[], Map<number, ProfilKedalaman>>();
function ambilProfil(transek: TitikTransek[], d: number): ProfilKedalaman {
  let peta = cacheProfil.get(transek);
  if (!peta) {
    peta = new Map();
    cacheProfil.set(transek, peta);
  }
  let p = peta.get(d);
  if (!p) {
    p = profilDenganCelah(transek, d);
    peta.set(d, p);
  }
  return p;
}

/** Jalankan semua skenario untuk satu jam. */
export function hitungJam(
  input: InputJam,
  parameter?: Partial<ParameterSkenario>,
  opsi: OpsiEnsemble = {},
): HasilJam {
  const p = normalisasiSkenario(parameter);
  const arahHadap = p.arah_hadap_muara_deg ?? 230;
  const theta0 = input.arah == null ? 0 : sudutDatang(input.arah, arahHadap);
  const hs = Math.max(0, input.hs);
  const T = Math.max(1, input.tm);
  const eta = input.muka_laut;

  const skenario: HasilSkenario[] = [];
  const ksList: number[] = [];
  const krList: number[] = [];
  for (const d of p.kedalaman_celah_m) {
    const h = Math.max(KEDALAMAN_MIN_M, d + eta);
    const Ks = koefisienShoaling(h, T);
    const Kr = refraksi(h, T, theta0).Kr;
    ksList.push(Ks);
    krList.push(Kr);
    const profil = opsi.transek ? ambilProfil(opsi.transek, d) : null;
    for (const arus of p.arus_sungai_ms ?? [0]) {
      const ar = pengaruhArus(h, T, arus);
      for (const gamma of p.gamma) {
        const batas = gamma * h;
        const bebas = ar.terblokir ? Number.POSITIVE_INFINITY : hs * Ks * Kr * ar.faktor;
        const rasio = Math.min(RASIO_MAKS, bebas / batas);
        const s: HasilSkenario = {
          d,
          gamma,
          arus,
          h: bulat(h),
          H_celah_bebas: bulat(Math.min(bebas, 99)),
          H_celah: bulat(Math.min(bebas, batas)),
          rasio: bulat(rasio),
          pecah: rasio >= 1,
        };
        if (profil) s.jarak_pecah_m = hs > 0 ? jarakMulaiPecah(profil, hs, T, theta0, eta, gamma) : null;
        skenario.push(s);
      }
    }
  }

  const rasio = skenario.map((s) => s.rasio);
  const Hc = skenario.map((s) => s.H_celah);
  const hasil: HasilJam = {
    waktu: input.waktu,
    input,
    theta0: bulat(theta0, 1),
    Ks_median: bulat(median(ksList)),
    Kr_median: bulat(median(krList)),
    skenario,
    jumlah_skenario: jumlahSkenario(p),
    jumlah_pecah: skenario.filter((s) => s.pecah).length,
    rasio_min: Math.min(...rasio),
    rasio_median: bulat(median(rasio)),
    rasio_maks: Math.max(...rasio),
    H_celah_min: Math.min(...Hc),
    H_celah_median: bulat(median(Hc)),
    H_celah_maks: Math.max(...Hc),
  };
  if (opsi.transek) {
    const jarak = skenario.map((s) => s.jarak_pecah_m).filter((x): x is number => x != null);
    const pecahSebagian = jarak.length * 2 >= skenario.length;
    hasil.jarak_pecah = {
      median: pecahSebagian ? Math.round(median(jarak)) : null,
      terdekat: jarak.length ? Math.min(...jarak) : null,
      terjauh: jarak.length ? Math.max(...jarak) : null,
    };
  }
  return hasil;
}

/** Versi ringan untuk klimatologi/backtest: hanya rasio median (tanpa objek skenario). */
export function rasioMedianCepat(input: Pick<InputJam, 'hs' | 'tm' | 'arah' | 'muka_laut'>, parameter?: Partial<ParameterSkenario>): number {
  const p = normalisasiSkenario(parameter);
  const theta0 = input.arah == null ? 0 : sudutDatang(input.arah, p.arah_hadap_muara_deg ?? 230);
  const T = Math.max(1, input.tm);
  const rasio: number[] = [];
  for (const d of p.kedalaman_celah_m) {
    const h = Math.max(KEDALAMAN_MIN_M, d + input.muka_laut);
    const dasar = Math.max(0, input.hs) * koefisienShoaling(h, T) * refraksi(h, T, theta0).Kr;
    for (const arus of p.arus_sungai_ms ?? [0]) {
      const ar = pengaruhArus(h, T, arus);
      for (const gamma of p.gamma) {
        rasio.push(ar.terblokir ? RASIO_MAKS : Math.min(RASIO_MAKS, (dasar * ar.faktor) / (gamma * h)));
      }
    }
  }
  return median(rasio);
}
