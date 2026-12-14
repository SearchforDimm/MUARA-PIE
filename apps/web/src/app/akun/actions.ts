'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { StatusAksi } from '@/lib/aksi';
import { ambilSesi, emailSintetis, halamanAwal, normalisasiHp, passwordTurunan, type Peran } from '@/lib/auth';
import { adaSupabaseServer } from '@/lib/env';
import { jamWib } from '@/lib/format';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServer } from '@/lib/supabase/server';

const BELUM = 'Fitur akun belum aktif di server ini.';
const PIN = z.string().regex(/^\d{6}$/, 'PIN harus 6 angka.');

export async function masuk(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  if (!adaSupabaseServer()) return { pesan: BELUM };
  const hp = normalisasiHp(String(fd.get('hp') ?? ''));
  const pin = PIN.safeParse(String(fd.get('pin') ?? ''));
  if (!hp) return { pesan: 'Nomor HP tidak dikenali. Tulis seperti 0812 3456 7890.' };
  if (!pin.success) return { pesan: pin.error.issues[0].message };

  const admin = supabaseAdmin();
  const { data: kunci } = await admin.rpc('cek_kunci_login', { p_no_hp: hp });
  if (kunci) return { pesan: `Terlalu banyak salah PIN. Nomor ini terkunci sampai ${jamWib(String(kunci))} WIB.` };

  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword({ email: emailSintetis(hp), password: passwordTurunan(hp, pin.data) });
  if (error || !data.user) {
    const { data: g } = await admin.rpc('catat_login_gagal', { p_no_hp: hp });
    const baris = Array.isArray(g) ? g[0] : g;
    if (baris?.terkunci_sampai) return { pesan: `Salah PIN 5 kali. Nomor ini terkunci sampai ${jamWib(baris.terkunci_sampai)} WIB.` };
    const sisa = Math.max(0, 5 - Number(baris?.gagal_berturut ?? 0));
    return { pesan: `Nomor HP atau PIN salah. Sisa ${sisa} kali percobaan sebelum terkunci 15 menit.` };
  }
  await admin.rpc('reset_login_gagal', { p_no_hp: hp });
  redirect(halamanAwal(data.user.app_metadata?.role as Peran));
}

export async function keluar(): Promise<void> {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect('/akun');
}

export async function gantiPin(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  const sesi = await ambilSesi();
  if (!sesi?.profil?.no_hp_normalized) return { pesan: 'Silakan masuk dulu.' };
  const lama = PIN.safeParse(String(fd.get('pin_lama') ?? ''));
  const baru = PIN.safeParse(String(fd.get('pin_baru') ?? ''));
  if (!lama.success || !baru.success) return { pesan: 'PIN harus 6 angka.' };
  if (fd.get('pin_baru') !== fd.get('pin_ulang')) return { pesan: 'PIN baru dan ulangannya tidak sama.' };
  const hp = sesi.profil.no_hp_normalized;
  const sb = await supabaseServer();
  // pastikan PIN lama benar dengan login ulang
  const cek = await sb.auth.signInWithPassword({ email: emailSintetis(hp), password: passwordTurunan(hp, lama.data) });
  if (cek.error) return { pesan: 'PIN lama salah.' };
  const { error } = await sb.auth.updateUser({ password: passwordTurunan(hp, baru.data) });
  if (error) return { pesan: 'PIN gagal diganti. Coba lagi.' };
  return { ok: true, pesan: 'PIN berhasil diganti. Pakai PIN baru saat masuk berikutnya.' };
}

export async function ubahNama(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  const sesi = await ambilSesi();
  if (!sesi) return { pesan: 'Silakan masuk dulu.' };
  const nama = String(fd.get('nama') ?? '').trim();
  if (nama.length < 1 || nama.length > 40) return { pesan: 'Nama panggilan 1–40 huruf.' };
  const sb = await supabaseServer();
  const { error } = await sb.from('profiles').update({ nama_panggilan: nama }).eq('id', sesi.userId);
  if (error) return { pesan: 'Nama gagal disimpan.' };
  return { ok: true, pesan: 'Nama panggilan disimpan.' };
}

/** Aktivasi akun dari kode undangan (nelayan dari ketua, ketua/SAR dari admin). */
export async function aktivasi(_: StatusAksi, fd: FormData): Promise<StatusAksi> {
  if (!adaSupabaseServer()) return { pesan: BELUM };
  const hp = normalisasiHp(String(fd.get('hp') ?? ''));
  const kode = String(fd.get('kode') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const nama = String(fd.get('nama') ?? '').trim();
  const pin = PIN.safeParse(String(fd.get('pin') ?? ''));
  if (!hp) return { pesan: 'Nomor HP tidak dikenali. Tulis seperti 0812 3456 7890.' };
  if (kode.length !== 8) return { pesan: 'Kode undangan terdiri dari 8 huruf/angka, misalnya ABCD-2345.' };
  if (nama.length < 1 || nama.length > 40) return { pesan: 'Isi nama panggilan (1–40 huruf).' };
  if (!pin.success) return { pesan: 'PIN harus 6 angka.' };
  if (fd.get('pin') !== fd.get('pin_ulang')) return { pesan: 'PIN dan ulangannya tidak sama.' };
  if (/^(\d)\1{5}$|^123456$|^654321$/.test(pin.data)) return { pesan: 'PIN terlalu mudah ditebak. Pilih 6 angka lain.' };

  const admin = supabaseAdmin();
  const { data: klaim, error: errKlaim } = await admin.rpc('klaim_undangan', { p_kode: kode, p_no_hp: hp });
  const u = Array.isArray(klaim) ? klaim[0] : klaim;
  if (errKlaim || !u) return { pesan: 'Kode undangan atau nomor HP tidak cocok, atau undangan sudah kedaluwarsa. Minta kode baru ke yang mengundang.' };

  const { data: dibuat, error: errBuat } = await admin.auth.admin.createUser({
    email: emailSintetis(hp),
    password: passwordTurunan(hp, pin.data),
    email_confirm: true,
    app_metadata: { role: u.target_role, kelompok_id: u.kelompok_id ?? null, no_hp: hp },
    user_metadata: { nama_panggilan: nama },
  });
  if (errBuat || !dibuat.user) {
    await admin.rpc('batalkan_klaim_undangan', { p_undangan_id: u.undangan_id });
    return { pesan: /already|registered|exists/i.test(errBuat?.message ?? '') ? 'Nomor HP ini sudah punya akun. Silakan masuk.' : 'Akun gagal dibuat. Coba lagi.' };
  }
  await admin.rpc('selesaikan_undangan', { p_undangan_id: u.undangan_id, p_user_id: dibuat.user.id });

  const sb = await supabaseServer();
  await sb.auth.signInWithPassword({ email: emailSintetis(hp), password: passwordTurunan(hp, pin.data) });
  redirect(halamanAwal(u.target_role as Peran));
}
