'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { pesanGalat, type StatusAksi } from '@/lib/aksi';
import { ambilSesi, normalisasiHp } from '@/lib/auth';
import { bacaFormRencana } from '@/lib/melaut';
import { supabaseServer } from '@/lib/supabase/server';

async function wajibKetua() {
  const sesi = await ambilSesi();
  if (sesi?.profil?.role !== 'ketua') throw new Error('Hanya ketua kelompok.');
  return sesi;
}

export async function catatUntukAnggota(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    await wajibKetua();
    const nelayan = z.string().uuid().safeParse(fd.get('nelayan_id'));
    if (!nelayan.success) return { pesan: 'Pilih anggota.' };
    const r = bacaFormRencana(fd);
    if (!r.success) return { pesan: r.error.issues[0].message };
    const sb = await supabaseServer();
    const { error } = await sb.from('rencana_melaut').insert({
      ...r.data,
      nelayan_id: nelayan.data,
      status: Date.parse(r.data.jam_berangkat) <= Date.now() ? 'di_laut' : 'terjadwal',
    });
    if (error) return { pesan: pesanGalat(error) };
    revalidatePath('/kelompok');
    return { ok: true, pesan: 'Keberangkatan anggota dicatat.' };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal menyimpan.' };
  }
}

export async function tandaiPulang(fd: FormData): Promise<void> {
  await wajibKetua();
  const id = z.string().uuid().parse(fd.get('id'));
  const sb = await supabaseServer();
  await sb.from('rencana_melaut').update({ status: 'pulang' }).eq('id', id);
  revalidatePath('/kelompok');
}

export async function undangAnggota(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    await wajibKetua();
    const hp = normalisasiHp(String(fd.get('hp') ?? ''));
    if (!hp) return { pesan: 'Nomor HP tidak dikenali.' };
    const catatan = String(fd.get('catatan') ?? '').trim().slice(0, 120) || null;
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc('buat_undangan', {
      p_target_role: 'nelayan',
      p_no_hp: hp,
      p_kelompok_id: null,
      p_berlaku_jam: 72,
      p_catatan: catatan,
    });
    if (error) return { pesan: pesanGalat(error, 'Undangan gagal dibuat.') };
    const u = Array.isArray(data) ? data[0] : data;
    revalidatePath('/kelompok');
    return { ok: true, pesan: 'Undangan dibuat. Kode hanya ditampilkan sekali ini.', data: { kode: u.kode, hp, berlaku: u.expires_at } };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal membuat undangan.' };
  }
}

export async function cabutUndangan(fd: FormData): Promise<void> {
  await wajibKetua();
  const id = z.string().uuid().parse(fd.get('id'));
  const sb = await supabaseServer();
  await sb.from('undangan').update({ revoked_at: new Date().toISOString() }).eq('id', id);
  revalidatePath('/kelompok');
}
