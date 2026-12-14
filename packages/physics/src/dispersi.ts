/**
 * Relasi dispersi gelombang linear:  ω² = g·k·tanh(k·h)
 *
 * `bilanganGelombangHunt` memakai aproksimasi Hunt (1979), galat < 0,25 %
 * di semua kedalaman, tanpa iterasi. `bilanganGelombangEksak` (Newton)
 * dipakai sebagai pembanding di unit test.
 */

export const G = 9.81;

const KOEF_HUNT = [
  0.6666666667, 0.3555555556, 0.1608465608, 0.0632098765, 0.0217540484, 0.0065407983,
] as const;

function cekInput(h: number, T: number): void {
  if (!(h > 0) || !Number.isFinite(h)) throw new RangeError(`Kedalaman harus > 0 (h=${h})`);
  if (!(T > 0) || !Number.isFinite(T)) throw new RangeError(`Periode harus > 0 (T=${T})`);
}

/** Bilangan gelombang k (rad/m) dengan aproksimasi Hunt. */
export function bilanganGelombangHunt(h: number, T: number): number {
  cekInput(h, T);
  const omega = (2 * Math.PI) / T;
  const y = (omega * omega * h) / G; // k0·h
  let poli = 1;
  let pangkat = y;
  for (const c of KOEF_HUNT) {
    poli += c * pangkat;
    pangkat *= y;
  }
  const c2 = (G * h) / (y + 1 / poli); // kecepatan fase kuadrat
  const C = Math.sqrt(c2);
  return omega / C;
}

/** Bilangan gelombang k (rad/m) eksak dengan iterasi Newton (pembanding). */
export function bilanganGelombangEksak(h: number, T: number): number {
  cekInput(h, T);
  const omega = (2 * Math.PI) / T;
  let k = bilanganGelombangHunt(h, T);
  for (let i = 0; i < 50; i++) {
    const th = Math.tanh(k * h);
    const f = G * k * th - omega * omega;
    const df = G * th + G * k * h * (1 - th * th);
    const langkah = f / df;
    k -= langkah;
    if (Math.abs(langkah) < 1e-14 * k) break;
  }
  return k;
}

export interface SifatGelombang {
  /** bilangan gelombang (rad/m) */
  k: number;
  /** panjang gelombang (m) */
  L: number;
  /** kecepatan fase (m/s) */
  C: number;
  /** kecepatan grup (m/s) */
  Cg: number;
  /** n = Cg / C */
  n: number;
}

/** Sifat gelombang pada kedalaman h untuk periode T (pakai Hunt). */
export function sifatGelombang(h: number, T: number): SifatGelombang {
  const k = bilanganGelombangHunt(h, T);
  const omega = (2 * Math.PI) / T;
  const C = omega / k;
  const kh = k * h;
  // sinh(2kh) meledak untuk laut dalam: batasi agar n → 0,5 tanpa overflow
  const n = kh > 20 ? 0.5 : 0.5 * (1 + (2 * kh) / Math.sinh(2 * kh));
  return { k, L: (2 * Math.PI) / k, C, Cg: n * C, n };
}

/** Sifat gelombang laut dalam (h → ∞). */
export function sifatLautDalam(T: number): SifatGelombang {
  if (!(T > 0)) throw new RangeError(`Periode harus > 0 (T=${T})`);
  const C = (G * T) / (2 * Math.PI);
  const L = C * T;
  return { k: (2 * Math.PI) / L, L, C, Cg: C / 2, n: 0.5 };
}
