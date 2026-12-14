/**
 * Transformasi gelombang dari laut dalam ke kedalaman tertentu:
 *   - shoaling (kekekalan fluks energi):      Ks = sqrt(Cg0 / Cg)
 *   - refraksi kontur sejajar (hukum Snell):  sin θ / C = sin θ0 / C0,  Kr = sqrt(cos θ0 / cos θ)
 *   - arus sungai berlawanan (kekekalan aksi gelombang, opsional)
 */
import { G, sifatGelombang, sifatLautDalam } from './dispersi';

/** Koefisien shoaling dari laut dalam ke kedalaman h. */
export function koefisienShoaling(h: number, T: number): number {
  const dalam = sifatLautDalam(T);
  const lokal = sifatGelombang(h, T);
  return Math.sqrt(dalam.Cg / lokal.Cg);
}

/** Batas sudut datang yang dihitung (derajat). Di atas ini gelombang hampir sejajar pantai. */
export const SUDUT_MAKS_DEG = 85;

/**
 * Sudut datang gelombang laut dalam relatif terhadap garis normal pantai (derajat, −90..90).
 * `arahDatang` dan `arahHadap` memakai konvensi kompas "dari arah" (0 = utara).
 * Contoh: muara menghadap 230°, ombak datang dari 198° → θ0 = −32°.
 */
export function sudutDatang(arahDatangDeg: number, arahHadapDeg: number): number {
  let d = arahDatangDeg - arahHadapDeg;
  d = ((((d + 180) % 360) + 360) % 360) - 180;
  return d;
}

export interface HasilRefraksi {
  /** koefisien refraksi */
  Kr: number;
  /** sudut datang laut dalam yang dipakai (derajat) */
  theta0: number;
  /** sudut datang di kedalaman h (derajat) */
  theta: number;
  /** true jika arah datang dari darat / terlalu miring dan dibatasi */
  dibatasi: boolean;
}

/** Refraksi kontur sejajar dari laut dalam ke kedalaman h. */
export function refraksi(h: number, T: number, theta0Deg: number): HasilRefraksi {
  let theta0 = theta0Deg;
  let dibatasi = false;
  if (Math.abs(theta0) > SUDUT_MAKS_DEG) {
    theta0 = Math.sign(theta0) * SUDUT_MAKS_DEG;
    dibatasi = true;
  }
  const C0 = sifatLautDalam(T).C;
  const C = sifatGelombang(h, T).C;
  const t0 = (theta0 * Math.PI) / 180;
  const sinT = (Math.sin(t0) * C) / C0;
  const t = Math.asin(Math.max(-1, Math.min(1, sinT)));
  return {
    Kr: Math.sqrt(Math.cos(t0) / Math.cos(t)),
    theta0,
    theta: (t * 180) / Math.PI,
    dibatasi,
  };
}

export interface HasilArus {
  /** faktor pengali tinggi gelombang akibat arus (1 = tanpa arus) */
  faktor: number;
  /** true jika gelombang terblokir arus (Cg ≤ U): pasti pecah */
  terblokir: boolean;
}

/**
 * Pengaruh arus sungai yang BERLAWANAN arah dengan gelombang (keluar dari muara)
 * pada kedalaman h. Kekekalan aksi gelombang E(Cg − U)/σ dengan frekuensi
 * absolut ω = σ − k·U tetap (U = laju arus keluar, m/s, ≥ 0).
 * Pembanding: kondisi tanpa arus di kedalaman yang sama.
 */
export function pengaruhArus(h: number, T: number, U: number): HasilArus {
  if (!(U > 0)) return { faktor: 1, terblokir: false };
  const omega = (2 * Math.PI) / T;
  const tanpaArus = sifatGelombang(h, T);
  // f(k) = g·k·tanh(kh) − (ω + kU)²  ; akar fisis = perubahan tanda pertama − → +
  const f = (k: number) => G * k * Math.tanh(k * h) - (omega + k * U) ** 2;
  let kBawah = tanpaArus.k * 0.5;
  if (f(kBawah) > 0) kBawah = tanpaArus.k * 0.01;
  let kAtas = NaN;
  let k = kBawah;
  for (let i = 0; i < 400; i++) {
    const kBerikut = k * 1.02;
    if (f(kBerikut) > 0) {
      kAtas = kBerikut;
      kBawah = k;
      break;
    }
    k = kBerikut;
  }
  if (!Number.isFinite(kAtas)) return { faktor: Number.POSITIVE_INFINITY, terblokir: true };
  for (let i = 0; i < 80; i++) {
    const tengah = 0.5 * (kBawah + kAtas);
    if (f(tengah) > 0) kAtas = tengah;
    else kBawah = tengah;
  }
  const kU = 0.5 * (kBawah + kAtas);
  const sigma = omega + kU * U;
  const kh = kU * h;
  const n = kh > 20 ? 0.5 : 0.5 * (1 + (2 * kh) / Math.sinh(2 * kh));
  const Cg = (n * sigma) / kU;
  if (Cg - U <= 0) return { faktor: Number.POSITIVE_INFINITY, terblokir: true };
  const faktor = Math.sqrt((sigma * tanpaArus.Cg) / (omega * (Cg - U)));
  return { faktor, terblokir: false };
}
