/**
 * Teks penjelasan per jam yang DIBANGUN DARI ANGKA MESIN (template, bukan LLM).
 * Setiap angka di kalimat berasal langsung dari HasilJamLengkap, dan bisa dites.
 */
import type { HasilJamLengkap } from './ramalan';

/** Format angka gaya Indonesia (koma desimal). */
export function angka(x: number, digit = 1): string {
  if (!Number.isFinite(x)) return '–';
  return x.toLocaleString('id-ID', { minimumFractionDigits: digit, maximumFractionDigits: digit }).replace('-', '−');
}

const MATA_ANGIN = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'];

export function arahKeTeks(derajat: number | null | undefined): string {
  if (derajat == null || !Number.isFinite(derajat)) return 'arah tidak diketahui';
  const i = Math.round((((derajat % 360) + 360) % 360) / 45) % 8;
  return MATA_ANGIN[i];
}

export function nomorBulan(b: number): string {
  return ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][b - 1] ?? '';
}

/** Muka laut ke kata: surut / pasang / sekitar rata-rata. */
export function mukaLautKeTeks(eta: number): string {
  if (eta <= -0.8) return 'surut rendah';
  if (eta <= -0.35) return 'surut';
  if (eta >= 0.8) return 'pasang tinggi';
  if (eta >= 0.35) return 'pasang';
  return 'sekitar rata-rata';
}

export interface Penjelasan {
  ringkas: string;
  kalimat: string[];
}

export function jelaskanJam(j: HasilJamLengkap): Penjelasan {
  const x = j.input;
  const kalimat: string[] = [];
  const asal = arahKeTeks(x.arah);
  kalimat.push(
    `Di laut lepas, ombak ${angka(x.hs)} m dengan periode ${angka(x.tm)} detik datang dari ${asal}${x.arah != null ? ` (${Math.round(x.arah)}°)` : ''}.`,
  );
  const naik = j.H_celah_maks > x.hs * 1.05;
  kalimat.push(
    `Muka laut ${angka(x.muka_laut, 2)} m terhadap MSL BIG (${mukaLautKeTeks(x.muka_laut)}, ${j.fase_pasut}), jadi celah sedalam sekitar ${angka(
      Math.min(...j.skenario.map((s) => s.h)),
    )}–${angka(Math.max(...j.skenario.map((s) => s.h)))} m.`,
  );
  if (j.jumlah_pecah === j.jumlah_skenario) {
    kalimat.push(
      `Di semua ${j.jumlah_skenario} skenario kedalaman dan indeks pecah, ombak ${naik ? 'meninggi dan ' : ''}sudah melewati batas pecah di celah.`,
    );
  } else if (j.jumlah_pecah === 0) {
    kalimat.push(`Tidak ada dari ${j.jumlah_skenario} skenario yang memperkirakan ombak pecah di celah.`);
  } else {
    kalimat.push(
      `${j.jumlah_pecah} dari ${j.jumlah_skenario} skenario memperkirakan ombak pecah di celah. Hasilnya bergantung pada kedalaman celah yang belum diketahui pasti.`,
    );
  }
  kalimat.push(
    `Keganasan di celah lebih tinggi dari ${Math.round(j.persentil_celah)}% pagi (04.00–07.00 WIB) di bulan ${nomorBulan(j.bulan)}, 2016–2026.`,
  );
  if (j.tingkat_celah.alasan === 'bmkg') {
    kalimat.unshift('Ada peringatan dini gelombang tinggi dari BMKG untuk Perairan Jember: semua jam ditampilkan paling berbahaya.');
  }
  const ringkas =
    j.tingkat_celah.alasan === 'bmkg'
      ? 'Peringatan BMKG aktif.'
      : `Ombak di celah lebih ganas dari ${Math.round(j.persentil_celah)}% pagi di bulan ${nomorBulan(j.bulan)}. Air ${j.fase_pasut}.`;
  return { ringkas, kalimat };
}

export interface KonteksPerahu {
  rasio_lebar: number;
  rasio_panjang: number;
  catatan: string[];
}

/**
 * Konteks perahu: tinggi ombak di celah dibanding ukuran perahu. INFORMASI saja,
 * bukan status aman/tidak (kriteria stabilitas GM dibuang: paper Untirta tidak memuat KM/GZ).
 */
export function konteksPerahu(Hcelah: number, panjang_m: number, lebar_m: number): KonteksPerahu {
  const catatan: string[] = [];
  const rl = Hcelah / lebar_m;
  const rp = Hcelah / panjang_m;
  catatan.push(`Ombak di celah sekitar ${angka(rl, 1)}× lebar perahu (${angka(lebar_m, 1)} m).`);
  if (rp >= 0.35) {
    catatan.push(
      `Pembanding literatur (uji Fastnet): ombak pecah setinggi ≥ 35% panjang perahu dari samping bisa membalikkan perahu. Di sini ${Math.round(rp * 100)}% dari ${angka(panjang_m, 0)} m.`,
    );
  }
  if (Hcelah >= 1.1) {
    catatan.push('Pembanding literatur (Wolfson Unit): perahu terbuka bisa terbalik di ombak pendek curam 1,1–1,2 m.');
  }
  return { rasio_lebar: Math.round(rl * 100) / 100, rasio_panjang: Math.round(rp * 100) / 100, catatan };
}
