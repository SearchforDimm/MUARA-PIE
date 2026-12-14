import { z } from 'zod';
import { normalisasiHpKlien } from './hp';
import { wibLokalKeIso } from './format';

export const ZONA = ['Dekat pantai (< 5 km)', 'Tengah (5–15 km)', 'Jauh (> 15 km)'] as const;

export const skemaRencana = z
  .object({
    perahu_id: z.string().uuid().nullable(),
    jumlah_awak: z.coerce.number().int().min(1, 'Jumlah awak minimal 1.').max(30, 'Jumlah awak maksimal 30.'),
    jam_berangkat: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Isi jam berangkat.'),
    perkiraan_pulang: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Isi perkiraan pulang.'),
    zona: z.enum(ZONA, { message: 'Pilih zona tujuan.' }),
    keterangan_zona: z.string().max(24).optional(),
    kontak_darurat: z.string().optional(),
  })
  .transform((v, ctx) => {
    const berangkat = wibLokalKeIso(v.jam_berangkat);
    const pulang = wibLokalKeIso(v.perkiraan_pulang);
    const selisih = Date.parse(pulang) - Date.parse(berangkat);
    if (selisih <= 0) ctx.addIssue({ code: 'custom', message: 'Perkiraan pulang harus setelah jam berangkat.' });
    if (selisih > 72 * 3600_000) ctx.addIssue({ code: 'custom', message: 'Rencana melaut paling lama 72 jam.' });
    let kontak: string | null = null;
    if (v.kontak_darurat?.trim()) {
      kontak = normalisasiHpKlien(v.kontak_darurat);
      if (!kontak) ctx.addIssue({ code: 'custom', message: 'Nomor kontak darurat tidak dikenali.' });
    }
    const ket = v.keterangan_zona?.trim();
    return {
      perahu_id: v.perahu_id,
      jumlah_awak: v.jumlah_awak,
      jam_berangkat: berangkat,
      perkiraan_pulang: pulang,
      zona_tujuan: ket ? `${v.zona}, ${ket}`.slice(0, 60) : v.zona,
      kontak_darurat: kontak,
    };
  });

export function bacaFormRencana(fd: FormData) {
  return skemaRencana.safeParse({
    perahu_id: (fd.get('perahu_id') as string) || null,
    jumlah_awak: fd.get('jumlah_awak'),
    jam_berangkat: fd.get('jam_berangkat'),
    perkiraan_pulang: fd.get('perkiraan_pulang'),
    zona: fd.get('zona'),
    keterangan_zona: (fd.get('keterangan_zona') as string) ?? undefined,
    kontak_darurat: (fd.get('kontak_darurat') as string) ?? undefined,
  });
}

export const NAMA_STATUS: Record<string, string> = {
  terjadwal: 'Akan berangkat',
  di_laut: 'Di laut',
  pulang: 'Sudah pulang',
  terlambat: 'Terlambat pulang',
};

/** Status tampilan: di_laut yang sudah lewat perkiraan pulang dianggap terlambat (pg_cron menyusul tiap 10 menit). */
export function statusTampil(r: { status: string; perkiraan_pulang: string; jam_berangkat: string }, sekarang = Date.now()): string {
  if (r.status === 'pulang') return 'pulang';
  if (Date.parse(r.perkiraan_pulang) < sekarang) return 'terlambat';
  if (r.status === 'terjadwal' && Date.parse(r.jam_berangkat) <= sekarang) return 'di_laut';
  return r.status;
}
