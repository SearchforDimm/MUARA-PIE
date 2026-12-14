/**
 * Dari angka mesin ke skala yang dibaca nelayan: lebih tenang ↔ lebih berbahaya.
 * MUARA TIDAK PERNAH menyatakan "aman".
 */

/**
 * Tabel klimatologi: untuk tiap bulan (indeks 0 = Januari) berisi 101 kuantil
 * (P0..P100) dari suatu besaran. Dibangun oleh scripts/build-data.ts dari
 * ERA5-Ocean + pasut BIG 2016–2026.
 */
export type TabelKuantil = number[][];

/** Persentil (0–100) nilai x terhadap 101 kuantil terurut (interpolasi linear). */
export function persentilDari(kuantil: number[], x: number): number {
  if (!kuantil.length || !Number.isFinite(x)) return NaN;
  if (x <= kuantil[0]) return 0;
  const n = kuantil.length - 1;
  if (x >= kuantil[n]) return 100;
  // cari dua kuantil yang mengapit x; jika ada beberapa kuantil sama, ambil tengahnya
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (kuantil[m] <= x) lo = m;
    else hi = m;
  }
  const a = kuantil[lo];
  const b = kuantil[hi];
  const t = b > a ? (x - a) / (b - a) : 0.5;
  return ((lo + t) / n) * 100;
}

/** Hitung 101 kuantil dari sampel. */
export function kuantilDari(sampel: number[]): number[] {
  const s = sampel.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return [];
  const hasil: number[] = [];
  for (let i = 0; i <= 100; i++) {
    const pos = (i / 100) * (s.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    hasil.push(Math.round((s[lo] + (s[hi] - s[lo]) * (pos - lo)) * 1000) / 1000);
  }
  return hasil;
}

export type Tingkat = 1 | 2 | 3 | 4 | 5;

export const LABEL_TINGKAT: Record<Tingkat, string> = {
  1: 'Lebih tenang',
  2: 'Sedang',
  3: 'Lebih berbahaya',
  4: 'Sangat berbahaya',
  5: 'Paling berbahaya',
};

export interface InfoTingkat {
  tingkat: Tingkat;
  label: string;
  alasan: 'persentil' | 'bmkg' | 'batas_bawah_semua_pecah' | 'batas_atas_tidak_pecah';
}

/**
 * Tingkat dari persentil keganasan (vs pagi-pagi bulan yang sama), dengan dua pagar fisika:
 *  - tidak satu pun skenario pecah → paling tinggi "Sedang"
 *  - semua skenario pecah          → paling rendah "Lebih berbahaya"
 * Peringatan BMKG kategori tinggi ke atas → selalu "Paling berbahaya".
 */
export function tentukanTingkat(
  persentil: number,
  jumlahPecah: number,
  jumlahSkenario: number,
  bmkgOverride = false,
): InfoTingkat {
  if (bmkgOverride) return { tingkat: 5, label: LABEL_TINGKAT[5], alasan: 'bmkg' };
  const p = Number.isFinite(persentil) ? persentil : 50;
  let t: Tingkat = p < 50 ? 1 : p < 75 ? 2 : p < 90 ? 3 : p < 97 ? 4 : 5;
  let alasan: InfoTingkat['alasan'] = 'persentil';
  if (jumlahPecah === 0 && t > 2) {
    t = 2;
    alasan = 'batas_atas_tidak_pecah';
  } else if (jumlahSkenario > 0 && jumlahPecah === jumlahSkenario && t < 3) {
    t = 3;
    alasan = 'batas_bawah_semua_pecah';
  }
  return { tingkat: t, label: LABEL_TINGKAT[t], alasan };
}

export type FasePasut = 'pasang' | 'surut' | 'menuju pasang' | 'menuju surut';

/** Fase pasut dari muka laut sekarang dan tren (m/jam). */
export function fasePasut(eta: number, tren: number): FasePasut {
  if (eta >= 0.35) return 'pasang';
  if (eta <= -0.35) return 'surut';
  return tren >= 0 ? 'menuju pasang' : 'menuju surut';
}
