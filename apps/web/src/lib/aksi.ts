export interface StatusAksi {
  ok?: boolean;
  pesan?: string;
  /** data tambahan untuk ditampilkan sekali (mis. kode undangan) */
  data?: Record<string, string>;
}

export const STATUS_AWAL: StatusAksi = {};

/** Pesan galat database yang aman ditampilkan (pesan trigger MUARA sudah berbahasa Indonesia). */
export function pesanGalat(e: { message?: string; code?: string } | null | undefined, cadangan = 'Gagal menyimpan. Coba lagi.'): string {
  const m = e?.message ?? '';
  if (!m) return cadangan;
  if (e?.code === '42501' || /permission denied|row-level security/i.test(m)) return 'Anda tidak berwenang melakukan ini.';
  if (/violates check constraint/i.test(m)) return 'Isian tidak sesuai aturan. Periksa lagi angka dan jamnya.';
  if (/duplicate key|unique/i.test(m)) return 'Data ini sudah ada.';
  if (/^[A-Z][a-z].*[a-z]/.test(m) && !/[{}]/.test(m)) return m;
  return cadangan;
}
