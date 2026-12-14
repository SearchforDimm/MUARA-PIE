/**
 * Ramalan 72 jam: ensemble per jam + persentil + tingkat + jam yang relatif lebih tenang.
 */
import { hitungJam, type HasilJam, type InputJam, type OpsiEnsemble } from './ensemble';
import type { ParameterSkenario } from './konfigurasi';
import { fasePasut, persentilDari, tentukanTingkat, type FasePasut, type InfoTingkat, type TabelKuantil } from './tingkat';

export interface Klimatologi {
  /** keterangan sumber & periode */
  sumber: string;
  /** kuantil rasio median celah, pagi 04.00–07.00 WIB, per bulan */
  rasio_pagi: TabelKuantil;
  /** kuantil Hs lepas pantai, semua jam, per bulan */
  hs_semua: TabelKuantil;
  /** jumlah sampel per bulan */
  n_rasio_pagi: number[];
  n_hs: number[];
}

export interface HasilJamLengkap extends HasilJam {
  /** bulan WIB (1–12) yang dipakai sebagai pembanding */
  bulan: number;
  persentil_celah: number;
  persentil_laut: number;
  tingkat_celah: InfoTingkat;
  tingkat_laut: InfoTingkat;
  fase_pasut: FasePasut;
  tren_pasut_m_per_jam: number;
}

export interface JendelaTenang {
  mulai: string;
  selesai: string;
  jam: number;
  rasio_rata: number;
  tingkat_maks: number;
  fase: FasePasut;
}

export interface Ramalan {
  jam: HasilJamLengkap[];
  jendela_tenang: JendelaTenang[];
  bmkg_override: boolean;
}

/** Bulan kalender di WIB (UTC+7). */
export function bulanWIB(waktuIso: string): number {
  const t = new Date(waktuIso).getTime() + 7 * 3600_000;
  return new Date(t).getUTCMonth() + 1;
}

export function jamWIB(waktuIso: string): number {
  const t = new Date(waktuIso).getTime() + 7 * 3600_000;
  return new Date(t).getUTCHours();
}

/** Tingkat laut lepas: murni persentil Hs vs semua jam bulan yang sama. */
function tingkatLaut(persentil: number, bmkg: boolean): InfoTingkat {
  return tentukanTingkat(persentil, 1, 2, bmkg);
}

export function lengkapiJam(
  hasil: HasilJam,
  klim: Klimatologi,
  trenPasut: number,
  bmkgOverride: boolean,
): HasilJamLengkap {
  const bulan = bulanWIB(hasil.waktu);
  const pCelah = persentilDari(klim.rasio_pagi[bulan - 1] ?? [], hasil.rasio_median);
  const pLaut = persentilDari(klim.hs_semua[bulan - 1] ?? [], hasil.input.hs);
  return {
    ...hasil,
    bulan,
    persentil_celah: Math.round(pCelah * 10) / 10,
    persentil_laut: Math.round(pLaut * 10) / 10,
    tingkat_celah: tentukanTingkat(pCelah, hasil.jumlah_pecah, hasil.jumlah_skenario, bmkgOverride),
    tingkat_laut: tingkatLaut(pLaut, bmkgOverride),
    fase_pasut: fasePasut(hasil.input.muka_laut, trenPasut),
    tren_pasut_m_per_jam: Math.round(trenPasut * 1000) / 1000,
  };
}

/**
 * Cari sampai 3 blok jam berurutan (≥ 2 jam) yang relatif lebih tenang
 * (tingkat celah ≤ 2), diurutkan menurut waktu. Tidak pernah disebut "aman".
 */
export function cariJendelaTenang(jam: HasilJamLengkap[], maks = 3): JendelaTenang[] {
  const blok: HasilJamLengkap[][] = [];
  let kini: HasilJamLengkap[] = [];
  for (const j of jam) {
    if (j.tingkat_celah.tingkat <= 2) kini.push(j);
    else {
      if (kini.length >= 2) blok.push(kini);
      kini = [];
    }
  }
  if (kini.length >= 2) blok.push(kini);
  // blok panjang dipecah jadi potongan maksimal 4 jam, ambil potongan terbaik tiap blok
  const kandidat = blok.map((b) => {
    if (b.length <= 4) return b;
    let terbaik = b.slice(0, 4);
    let skor = Infinity;
    for (let i = 0; i + 4 <= b.length; i++) {
      const s = b.slice(i, i + 4).reduce((a, x) => a + x.rasio_median, 0);
      if (s < skor) {
        skor = s;
        terbaik = b.slice(i, i + 4);
      }
    }
    return terbaik;
  });
  return kandidat
    .map((b) => {
      const rata = b.reduce((a, x) => a + x.rasio_median, 0) / b.length;
      const tengah = b[b.length >> 1];
      return {
        mulai: b[0].waktu,
        selesai: new Date(new Date(b[b.length - 1].waktu).getTime() + 3600_000).toISOString(),
        jam: b.length,
        rasio_rata: Math.round(rata * 100) / 100,
        tingkat_maks: Math.max(...b.map((x) => x.tingkat_celah.tingkat)),
        fase: tengah.fase_pasut,
      };
    })
    .sort((a, b) => a.rasio_rata - b.rasio_rata)
    .slice(0, maks)
    .sort((a, b) => a.mulai.localeCompare(b.mulai));
}

/** Hitung ramalan lengkap dari deret input per jam (sudah urut waktu). */
export function hitungRamalan(
  input: InputJam[],
  klim: Klimatologi,
  parameter?: Partial<ParameterSkenario>,
  opsi: OpsiEnsemble & { bmkgOverride?: boolean | ((waktuIso: string) => boolean) } = {},
): Ramalan {
  const o = opsi.bmkgOverride;
  const bmkgPada = (w: string) => (typeof o === 'function' ? o(w) : !!o);
  const jam = input.map((x, i) => {
    const sebelum = input[i - 1]?.muka_laut;
    const sesudah = input[i + 1]?.muka_laut;
    const tren =
      sesudah != null && sebelum != null
        ? (sesudah - sebelum) / 2
        : sesudah != null
          ? sesudah - x.muka_laut
          : sebelum != null
            ? x.muka_laut - sebelum
            : 0;
    return lengkapiJam(hitungJam(x, parameter, opsi), klim, tren, bmkgPada(x.waktu));
  });
  return { jam, jendela_tenang: cariJendelaTenang(jam), bmkg_override: jam.some((j) => j.tingkat_celah.alasan === 'bmkg') };
}
