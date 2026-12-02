/**
 * MUARA-PIE · scripts/lib/srgi.ts
 * Parser & validator file prediksi pasut BIG SRGI. Modul MURNI (tanpa I/O
 * jaringan/database) supaya bisa diuji unit dan dipakai ulang.
 *
 * Format file (9 baris header, lalu data dipisah spasi):
 *   Prediksi Pasang Surut BIG
 *   ...
 *   Lat: -8.38  Lon: 113.47
 *
 *        Lat       Lon        yyyy-mm-dd hh:mm:ss (UTC)     z(m)
 *
 *       -8.3800  113.4700     2027-01-01 00:00:00    -0.502
 */

export const STASIUN_PUGER = { lat: -8.38, lon: 113.47 } as const;

/** Titik kalibrasi riset: 25 Sep 2025 05:00 WIB = 24 Sep 2025 22:00 UTC (surut, ≈ -1,11 m MSL BIG). */
export const KALIBRASI = {
  waktuUtcMs: Date.UTC(2025, 8, 24, 22, 0, 0),
  elevasiM: -1.11,
  toleransiM: 0.02,
} as const;

const JAM_MS = 3_600_000;
const RE_HEADER_UTC = /hh:mm:ss\s*\(UTC\)/i;
const RE_DATA = /^\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})\s+(-?\d+(?:\.\d+)?)\s*$/;

export interface BarisPasut {
  waktuUtcMs: number;
  elevasiM: number;
}

export interface HasilParse {
  namaFile: string;
  baris: BarisPasut[];
  barisHeader: number;
}

export class GalatSrgi extends Error {}

/** Parse satu file. Melempar GalatSrgi jika zona waktu bukan UTC, stasiun salah, atau baris rusak. */
export function parseSrgi(teks: string, namaFile: string): HasilParse {
  const lines = teks.split(/\r?\n/);
  let headerUtc = false;
  let barisHeader = 0;
  const baris: BarisPasut[] = [];

  lines.forEach((line, i) => {
    const m = RE_DATA.exec(line);
    if (!m) {
      if (RE_HEADER_UTC.test(line)) headerUtc = true;
      if (line.trim() !== '' && baris.length > 0) {
        throw new GalatSrgi(`${namaFile}:${i + 1} baris data tidak dikenali: "${line.trim()}"`);
      }
      if (baris.length === 0) barisHeader++;
      return;
    }
    if (!headerUtc) {
      // Pengecekan zona waktu WAJIB: tolak file yang tidak menyatakan UTC di header
      throw new GalatSrgi(`${namaFile}: header tidak menyatakan "(UTC)" sebelum data. Seeding dibatalkan.`);
    }
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    if (Math.abs(lat - STASIUN_PUGER.lat) > 0.001 || Math.abs(lon - STASIUN_PUGER.lon) > 0.001) {
      throw new GalatSrgi(`${namaFile}:${i + 1} stasiun ${lat}/${lon} bukan Puger ${STASIUN_PUGER.lat}/${STASIUN_PUGER.lon}`);
    }
    const [y, mo, d, h, mi, s] = m.slice(3, 9).map(Number) as [number, number, number, number, number, number];
    const t = Date.UTC(y, mo - 1, d, h, mi, s);
    const cek = new Date(t);
    if (cek.getUTCMonth() !== mo - 1 || cek.getUTCDate() !== d || mi !== 0 || s !== 0) {
      throw new GalatSrgi(`${namaFile}:${i + 1} waktu tidak valid/bukan jam bulat: ${m[3]}-${m[4]}-${m[5]} ${m[6]}:${m[7]}:${m[8]}`);
    }
    const z = Number(m[9]);
    if (!Number.isFinite(z) || z < -3 || z > 3) {
      throw new GalatSrgi(`${namaFile}:${i + 1} elevasi di luar -3..3 m: ${m[9]}`);
    }
    baris.push({ waktuUtcMs: t, elevasiM: z });
  });

  if (baris.length === 0) throw new GalatSrgi(`${namaFile}: tidak ada baris data`);
  return { namaFile, baris, barisHeader };
}

export interface HasilGabung {
  /** urut naik berdasarkan waktu, unik per jam */
  seri: Array<BarisPasut & { sumberFile: string }>;
  duplikatIdentik: number;
}

/** Gabungkan beberapa file; duplikat identik dibuang, duplikat BERBEDA nilai = galat. */
export function gabungkan(files: HasilParse[]): HasilGabung {
  const peta = new Map<number, BarisPasut & { sumberFile: string }>();
  let duplikatIdentik = 0;
  for (const f of files) {
    for (const b of f.baris) {
      const ada = peta.get(b.waktuUtcMs);
      if (ada) {
        if (Math.abs(ada.elevasiM - b.elevasiM) > 1e-9) {
          throw new GalatSrgi(
            `Konflik ${new Date(b.waktuUtcMs).toISOString()}: ${ada.sumberFile}=${ada.elevasiM} vs ${f.namaFile}=${b.elevasiM}`,
          );
        }
        duplikatIdentik++;
        continue;
      }
      peta.set(b.waktuUtcMs, { ...b, sumberFile: f.namaFile });
    }
  }
  const seri = [...peta.values()].sort((a, b) => a.waktuUtcMs - b.waktuUtcMs);
  return { seri, duplikatIdentik };
}

/** Daftar celah (jam yang hilang) dalam seri per jam. */
export function cariCelah(seri: BarisPasut[]): Array<{ dariMs: number; sampaiMs: number; jamHilang: number }> {
  const celah = [];
  for (let i = 1; i < seri.length; i++) {
    const selisih = seri[i]!.waktuUtcMs - seri[i - 1]!.waktuUtcMs;
    if (selisih !== JAM_MS) {
      celah.push({ dariMs: seri[i - 1]!.waktuUtcMs, sampaiMs: seri[i]!.waktuUtcMs, jamHilang: selisih / JAM_MS - 1 });
    }
  }
  return celah;
}

export interface HasilKalibrasi {
  tersedia: boolean;
  nilaiUtc?: number;   // nilai jika timestamp = UTC (benar)
  nilaiWib?: number;   // nilai jika timestamp ternyata WIB (salah tafsir)
  lulus: boolean;
}

/**
 * Bukti zona waktu numerik: pada 05:00 WIB 25 Sep 2025 laut sedang surut (≈ -1,11 m).
 * Tafsiran UTC harus cocok; tafsiran WIB (offset 7 jam) memberi nilai pasang.
 */
export function cekKalibrasiUtc(seri: BarisPasut[]): HasilKalibrasi {
  const cari = (t: number) => seri.find((b) => b.waktuUtcMs === t)?.elevasiM;
  const nilaiUtc = cari(KALIBRASI.waktuUtcMs);
  const nilaiWib = cari(KALIBRASI.waktuUtcMs + 7 * JAM_MS);
  if (nilaiUtc === undefined) return { tersedia: false, lulus: true };
  return {
    tersedia: true,
    nilaiUtc,
    nilaiWib,
    lulus: Math.abs(nilaiUtc - KALIBRASI.elevasiM) <= KALIBRASI.toleransiM,
  };
}

export function keWib(ms: number): string {
  return new Date(ms + 7 * JAM_MS).toISOString().replace('T', ' ').slice(0, 16) + ' WIB';
}

export function potong<T>(arr: T[], ukuran: number): T[][] {
  const hasil: T[][] = [];
  for (let i = 0; i < arr.length; i += ukuran) hasil.push(arr.slice(i, i + ukuran));
  return hasil;
}
