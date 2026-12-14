'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { pesanGalat, type StatusAksi } from '@/lib/aksi';
import { ambilSesi, normalisasiHp } from '@/lib/auth';
import { adaSupabase } from '@/lib/env';
import { wibLokalKeIso } from '@/lib/format';
import { supabaseServer } from '@/lib/supabase/server';

export async function masukAdmin(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  if (!adaSupabase()) return { pesan: 'Fitur akun belum aktif di server ini.' };
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const password = String(fd.get('password') ?? '');
  if (!email || !password) return { pesan: 'Isi email dan password.' };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { pesan: 'Email atau password salah.' };
  if (data.user.app_metadata?.role !== 'admin') {
    await sb.auth.signOut();
    return { pesan: 'Akun ini bukan admin.' };
  }
  redirect('/admin/2fa');
}

async function wajibAdmin() {
  const sesi = await ambilSesi();
  if (sesi?.peran !== 'admin' || sesi.aal !== 'aal2') throw new Error('Hanya admin dengan 2FA.');
  return sesi;
}

const KATEGORI = ['tenang', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi', 'ekstrem', 'sangat_ekstrem'] as const;

export async function tambahPeringatan(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    await wajibAdmin();
    const s = z
      .object({
        wilayah: z.enum(['perairan_jember', 'samudra_hindia_selatan_jatim']),
        kategori: z.enum(KATEGORI),
        berlaku_mulai: z.string().min(16),
        berlaku_sampai: z.string().min(16),
        tautan_sumber: z.string().url().startsWith('https://', 'Tautan harus https://'),
        keterangan: z.string().max(280).optional(),
      })
      .safeParse(Object.fromEntries(fd));
    if (!s.success) return { pesan: s.error.issues[0].message };
    const mulai = wibLokalKeIso(s.data.berlaku_mulai);
    const sampai = wibLokalKeIso(s.data.berlaku_sampai);
    if (Date.parse(sampai) <= Date.parse(mulai)) return { pesan: 'Waktu berakhir harus setelah waktu mulai.' };
    const sb = await supabaseServer();
    const { error } = await sb.from('peringatan_bmkg').insert({
      wilayah: s.data.wilayah,
      kategori: s.data.kategori,
      berlaku_mulai: mulai,
      berlaku_sampai: sampai,
      tautan_sumber: s.data.tautan_sumber,
      keterangan: s.data.keterangan?.trim() || null,
    });
    if (error) return { pesan: pesanGalat(error) };
    revalidatePath('/', 'layout');
    return { ok: true, pesan: 'Peringatan disimpan dan langsung berlaku di semua halaman.' };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal.' };
  }
}

export async function cabutPeringatan(fd: FormData): Promise<void> {
  await wajibAdmin();
  const id = z.coerce.number().int().parse(fd.get('id'));
  const sb = await supabaseServer();
  await sb.from('peringatan_bmkg').update({ dicabut_at: new Date().toISOString() }).eq('id', id);
  revalidatePath('/', 'layout');
}

function daftarAngka(v: FormDataEntryValue | null): number[] {
  return String(v ?? '')
    .split(/;|\s+|,\s+/)
    .map((x) => x.trim().replace(',', '.'))
    .filter(Boolean)
    .map(Number);
}

export async function buatSkenario(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    await wajibAdmin();
    const kedalaman = daftarAngka(fd.get('kedalaman'));
    const gamma = daftarAngka(fd.get('gamma'));
    const arus = daftarAngka(fd.get('arus'));
    const alasan = String(fd.get('alasan') ?? '').trim();
    if (!kedalaman.length || kedalaman.some((x) => !(x >= 0.5 && x <= 10))) return { pesan: 'Kedalaman celah 0,5–10 m.' };
    if (!gamma.length || gamma.some((x) => !(x >= 0.3 && x <= 1.5))) return { pesan: 'Indeks pecah γ 0,3–1,5.' };
    if (arus.some((x) => !(x >= 0 && x <= 3))) return { pesan: 'Arus sungai 0–3 m/s.' };
    if (alasan.length < 10) return { pesan: 'Alasan wajib diisi minimal 10 huruf.' };
    const sb = await supabaseServer();
    const { data: lama } = await sb.from('skenario_versi').select('parameter').eq('aktif', true).maybeSingle();
    const parameter = {
      ...((lama?.parameter as object) ?? {}),
      kedalaman_celah_m: kedalaman,
      gamma,
      ...(arus.length ? { arus_sungai_ms: [0, ...arus.filter((x) => x > 0)] } : { arus_sungai_ms: [0] }),
    };
    const { data, error } = await sb.rpc('buat_skenario_versi', { p_parameter: parameter, p_alasan: alasan });
    if (error) return { pesan: pesanGalat(error) };
    revalidatePath('/', 'layout');
    return { ok: true, pesan: `Skenario versi ${(data as { versi: number })?.versi ?? 'baru'} aktif.` };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal.' };
  }
}

export async function buatKelompok(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    await wajibAdmin();
    const s = z
      .object({
        nama: z.string().trim().min(3, 'Nama kelompok minimal 3 huruf.').max(80),
        desa: z.string().trim().min(2, 'Isi desa.').max(60),
        nama_pos_sar: z.string().trim().max(80).optional(),
        kontak_pos_sar: z
          .string()
          .trim()
          .regex(/^[0-9+ ()-]{3,20}$/, 'Nomor Pos SAR tidak valid.')
          .optional()
          .or(z.literal('')),
      })
      .safeParse(Object.fromEntries(fd));
    if (!s.success) return { pesan: s.error.issues[0].message };
    const sb = await supabaseServer();
    const { error } = await sb.from('kelompok').insert({
      nama: s.data.nama,
      desa: s.data.desa,
      nama_pos_sar: s.data.nama_pos_sar || null,
      kontak_pos_sar: s.data.kontak_pos_sar || null,
    });
    if (error) return { pesan: pesanGalat(error) };
    revalidatePath('/admin');
    return { ok: true, pesan: `Kelompok ${s.data.nama} dibuat.` };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal.' };
  }
}

export async function undangPengurus(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  try {
    await wajibAdmin();
    const peran = z.enum(['ketua', 'sar']).parse(fd.get('peran'));
    const hp = normalisasiHp(String(fd.get('hp') ?? ''));
    if (!hp) return { pesan: 'Nomor HP tidak dikenali.' };
    const kelompok = peran === 'ketua' ? String(fd.get('kelompok_id') ?? '') || null : null;
    if (peran === 'ketua' && !kelompok) return { pesan: 'Pilih kelompok untuk ketua.' };
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc('buat_undangan', {
      p_target_role: peran,
      p_no_hp: hp,
      p_kelompok_id: kelompok,
      p_berlaku_jam: 72,
      p_catatan: String(fd.get('catatan') ?? '').trim().slice(0, 120) || null,
    });
    if (error) return { pesan: pesanGalat(error, 'Undangan gagal dibuat.') };
    const u = Array.isArray(data) ? data[0] : data;
    revalidatePath('/admin');
    return { ok: true, pesan: 'Undangan dibuat. Kode hanya ditampilkan sekali ini.', data: { kode: u.kode, hp, berlaku: u.expires_at } };
  } catch (e) {
    return { pesan: e instanceof Error ? e.message : 'Gagal.' };
  }
}
