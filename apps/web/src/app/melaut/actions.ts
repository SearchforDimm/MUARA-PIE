'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { pesanGalat, type StatusAksi } from '@/lib/aksi';
import { ambilSesi } from '@/lib/auth';
import { bacaFormRencana } from '@/lib/melaut';
import { supabaseServer } from '@/lib/supabase/server';

async function wajibLogin() {
  const sesi = await ambilSesi();
  if (!sesi?.profil || !['nelayan', 'ketua'].includes(sesi.profil.role)) throw new Error('Silakan masuk sebagai nelayan atau ketua.');
  return sesi;
}

export async function catatRencana(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    const sesi = await wajibLogin();
    const r = bacaFormRencana(fd);
    if (!r.success) return { pesan: r.error.issues[0].message };
    const sb = await supabaseServer();
    const berangkatSudah = Date.parse(r.data.jam_berangkat) <= Date.now();
    const { error } = await sb.from('rencana_melaut').insert({
      ...r.data,
      nelayan_id: sesi.userId,
      status: berangkatSudah ? 'di_laut' : 'terjadwal',
    });
    if (error) return { pesan: pesanGalat(error) };
    revalidatePath('/melaut');
    return { ok: true, pesan: 'Rencana melaut dicatat. Ketua kelompok akan melihatnya di papan laut.' };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal menyimpan.' };
  }
}

export async function ubahStatus(fd: FormData): Promise<void> {
  await wajibLogin();
  const id = z.string().uuid().parse(fd.get('id'));
  const status = z.enum(['di_laut', 'pulang']).parse(fd.get('status'));
  const sb = await supabaseServer();
  await sb.from('rencana_melaut').update({ status }).eq('id', id);
  revalidatePath('/melaut');
  revalidatePath('/kelompok');
}

export async function perpanjang(fd: FormData): Promise<void> {
  await wajibLogin();
  const id = z.string().uuid().parse(fd.get('id'));
  const jam = z.coerce.number().int().min(1).max(12).parse(fd.get('jam'));
  const sb = await supabaseServer();
  const { data } = await sb.from('rencana_melaut').select('perkiraan_pulang, jam_berangkat, status').eq('id', id).single();
  if (!data) return;
  const dasar = Math.max(Date.now(), Date.parse(data.perkiraan_pulang));
  const baru = new Date(Math.min(dasar + jam * 3600_000, Date.parse(data.jam_berangkat) + 72 * 3600_000)).toISOString();
  await sb
    .from('rencana_melaut')
    .update({ perkiraan_pulang: baru, ...(data.status === 'terlambat' ? { status: 'di_laut' } : {}) })
    .eq('id', id);
  revalidatePath('/melaut');
  revalidatePath('/kelompok');
}

export async function batalkan(fd: FormData): Promise<void> {
  await wajibLogin();
  const id = z.string().uuid().parse(fd.get('id'));
  const sb = await supabaseServer();
  await sb.from('rencana_melaut').delete().eq('id', id).eq('status', 'terjadwal');
  revalidatePath('/melaut');
}

const skemaPerahu = z.object({
  nama: z.string().trim().min(1, 'Isi nama perahu.').max(40),
  kelas: z.enum(['jukung', 'sekoci', 'payang', 'lainnya']),
  panjang_m: z.coerce.number().min(2, 'Panjang 2–30 m.').max(30, 'Panjang 2–30 m.'),
  lebar_m: z.coerce.number().min(0.5, 'Lebar 0,5–8 m.').max(8, 'Lebar 0,5–8 m.'),
});

const angkaKoma = (v: FormDataEntryValue | null) => String(v ?? '').replace(',', '.');

export async function simpanPerahu(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    const sesi = await wajibLogin();
    const p = skemaPerahu.safeParse({
      nama: fd.get('nama'),
      kelas: fd.get('kelas'),
      panjang_m: angkaKoma(fd.get('panjang_m')),
      lebar_m: angkaKoma(fd.get('lebar_m')),
    });
    if (!p.success) return { pesan: p.error.issues[0].message };
    const sb = await supabaseServer();
    const { error } = await sb.from('perahu').insert({ ...p.data, pemilik_id: sesi.userId, sumber_ukuran: 'manual' });
    if (error) return { pesan: pesanGalat(error) };
    revalidatePath('/melaut');
    return { ok: true, pesan: `Perahu "${p.data.nama}" disimpan.` };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal menyimpan.' };
  }
}

export async function hapusPerahu(fd: FormData): Promise<void> {
  await wajibLogin();
  const id = z.string().uuid().parse(fd.get('id'));
  const sb = await supabaseServer();
  await sb.from('perahu').delete().eq('id', id);
  revalidatePath('/melaut');
}
