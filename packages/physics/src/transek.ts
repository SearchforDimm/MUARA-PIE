/**
 * Profil kedalaman sepanjang garis transek (BATNAS v1.6) dari titik model
 * gelombang (−8,54 / 113,46) ke mulut muara, dan pencarian titik ombak mulai pecah.
 *
 * BATNAS terlalu kasar di dekat muara (garis lurus melewati gumuk pasir/jetty),
 * jadi bagian dekat muara diganti dengan interpolasi linear dari titik BATNAS
 * terakhir yang masih laut ke kedalaman skenario celah.
 */
import { koefisienShoaling, refraksi } from './transformasi';

export interface TitikTransek {
  /** jarak ke mulut muara (m) */
  jarak_m: number;
  lat: number;
  lon: number;
  /** elevasi dasar laut terhadap MSL (m, negatif = di bawah laut) */
  elevasi_msl_m: number;
}

/** Kedalaman minimum titik BATNAS yang masih dipercaya sebelum masuk zona celah (m). */
export const BATAS_PERCAYA_BATNAS_M = 4;

export interface ProfilKedalaman {
  jarak_m: number[];
  /** kedalaman dasar terhadap MSL (m, positif) */
  dasar_m: number[];
  /** jarak titik BATNAS terakhir yang dipakai (m dari muara) */
  jarak_sambung_m: number;
}

/**
 * Bangun profil kedalaman (positif ke bawah, thd MSL) dengan kedalaman celah `d`.
 * Titik diurutkan dari laut lepas (jarak besar) ke muara (jarak 0).
 */
export function profilDenganCelah(titik: TitikTransek[], d: number): ProfilKedalaman {
  const urut = [...titik].sort((a, b) => b.jarak_m - a.jarak_m);
  // titik sambung: titik paling dekat muara yang kedalamannya ≥ batas, sebelum
  // transek pertama kali menyentuh daratan/dangkal
  let idxSambung = urut.length - 1;
  for (let i = 0; i < urut.length; i++) {
    if (-urut[i].elevasi_msl_m < BATAS_PERCAYA_BATNAS_M) {
      idxSambung = Math.max(0, i - 1);
      break;
    }
  }
  const sambung = urut[idxSambung];
  const dSambung = Math.max(-sambung.elevasi_msl_m, d);
  const jarak: number[] = [];
  const dasar: number[] = [];
  for (let i = 0; i <= idxSambung; i++) {
    jarak.push(urut[i].jarak_m);
    dasar.push(Math.max(-urut[i].elevasi_msl_m, 0.01));
  }
  // zona celah: interpolasi linear ke d, langkah ±50 m
  const langkah = 50;
  const n = Math.max(1, Math.round(sambung.jarak_m / langkah));
  for (let j = 1; j <= n; j++) {
    const x = sambung.jarak_m * (1 - j / n);
    jarak.push(x);
    dasar.push(dSambung + (d - dSambung) * (j / n));
  }
  return { jarak_m: jarak, dasar_m: dasar, jarak_sambung_m: sambung.jarak_m };
}

/**
 * Cari jarak (m dari muara) tempat ombak pertama kali pecah, berjalan dari laut
 * lepas ke muara. Null jika tidak pecah sampai muara.
 */
export function jarakMulaiPecah(
  profil: ProfilKedalaman,
  H0: number,
  T: number,
  theta0Deg: number,
  eta: number,
  gamma: number,
): number | null {
  for (let i = 0; i < profil.jarak_m.length; i++) {
    const h = profil.dasar_m[i] + eta;
    if (h <= 0.05) return profil.jarak_m[i];
    const H = H0 * koefisienShoaling(h, T) * refraksi(h, T, theta0Deg).Kr;
    if (H >= gamma * h) return profil.jarak_m[i];
  }
  return null;
}

/** Titik (lat, lon) pada transek di jarak tertentu dari muara (interpolasi linear). */
export function titikPadaJarak(titik: TitikTransek[], jarak: number): { lat: number; lon: number } {
  const urut = [...titik].sort((a, b) => a.jarak_m - b.jarak_m);
  if (jarak <= urut[0].jarak_m) return { lat: urut[0].lat, lon: urut[0].lon };
  for (let i = 1; i < urut.length; i++) {
    if (jarak <= urut[i].jarak_m) {
      const a = urut[i - 1];
      const b = urut[i];
      const t = (jarak - a.jarak_m) / (b.jarak_m - a.jarak_m);
      return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
    }
  }
  const akhir = urut[urut.length - 1];
  return { lat: akhir.lat, lon: akhir.lon };
}
