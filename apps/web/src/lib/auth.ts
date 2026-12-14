import 'server-only';
import { createHmac } from 'node:crypto';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { adaSupabase, env } from './env';
import { supabaseServer } from './supabase/server';

export type Peran = 'nelayan' | 'ketua' | 'admin' | 'sar';

/** Identik dengan public.normalisasi_no_hp di 003_functions_and_audit.sql (ada tes silang). */
export function normalisasiHp(p: string | null | undefined): string | null {
  const d = (p ?? '').replace(/[^0-9]/g, '');
  if (/^628[0-9]{7,11}$/.test(d)) return d;
  if (/^08[0-9]{7,11}$/.test(d)) return `62${d.slice(1)}`;
  if (/^8[0-9]{7,11}$/.test(d)) return `62${d}`;
  return null;
}

/** Email sintetis untuk login nomor HP (tidak pernah menerima email). */
export function emailSintetis(hp: string): string {
  return `${hp}@${env.syntheticDomain}`;
}

/**
 * Password Supabase diturunkan dari nomor HP + PIN dengan HMAC (pepper rahasia di server).
 * PIN 6 digit saja terlalu lemah sebagai password; dengan pepper, bocornya database Auth
 * tidak bisa dipakai menebak PIN tanpa pepper. Kunci 5x salah → 15 menit di DB.
 */
export function passwordTurunan(hp: string, pin: string): string {
  if (!/^[0-9a-f]{64}$/i.test(env.pinPepper)) throw new Error('PIN_AUTH_PEPPER belum diatur (64 karakter hex)');
  return createHmac('sha256', Buffer.from(env.pinPepper, 'hex')).update(`${hp}:${pin}`).digest('hex');
}

export interface Profil {
  id: string;
  role: Peran;
  kelompok_id: string | null;
  nama_panggilan: string;
  no_hp_normalized: string | null;
  aktif: boolean;
}

export interface Sesi {
  userId: string;
  email: string | null;
  peran: Peran | null;
  aal: string | null;
  profil: Profil | null;
}

/** Sesi pengguna saat ini (diverifikasi ke server Auth), atau null. */
export const ambilSesi = cache(async (): Promise<Sesi | null> => {
  if (!adaSupabase()) return null;
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return null;
    let aal: string | null = null;
    try {
      const { data: aalData } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      aal = aalData?.currentLevel ?? null;
    } catch {
      aal = null;
    }
    const { data: profil } = await sb
      .from('profiles')
      .select('id, role, kelompok_id, nama_panggilan, no_hp_normalized, aktif')
      .eq('id', data.user.id)
      .maybeSingle();
    return {
      userId: data.user.id,
      email: data.user.email ?? null,
      peran: (data.user.app_metadata?.role as Peran) ?? null,
      aal,
      profil: (profil as Profil) ?? null,
    };
  } catch {
    return null;
  }
});

/** Wajibkan login dengan salah satu peran; arahkan ke halaman yang sesuai bila tidak. */
export async function wajibPeran(...peran: Peran[]): Promise<Sesi & { profil: Profil }> {
  const sesi = await ambilSesi();
  if (!sesi || !sesi.profil) redirect('/akun');
  if (!sesi.profil.aktif) redirect('/akun?pesan=nonaktif');
  if (!peran.includes(sesi.profil.role)) redirect(halamanAwal(sesi.profil.role));
  return sesi as Sesi & { profil: Profil };
}

export function halamanAwal(peran: Peran | null | undefined): string {
  switch (peran) {
    case 'nelayan':
      return '/melaut';
    case 'ketua':
      return '/kelompok';
    case 'sar':
      return '/sar';
    case 'admin':
      return '/admin';
    default:
      return '/akun';
  }
}

/** Perahu milik pengguna login (untuk konteks perahu di rincian jam). */
export async function perahuPenggunaIni(): Promise<{ nama: string; panjang: number; lebar: number }[]> {
  const sesi = await ambilSesi();
  if (!sesi?.profil || !['nelayan', 'ketua'].includes(sesi.profil.role)) return [];
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from('perahu').select('nama, panjang_m, lebar_m').eq('pemilik_id', sesi.userId);
    return (data ?? []).map((p) => ({ nama: p.nama, panjang: Number(p.panjang_m), lebar: Number(p.lebar_m) }));
  } catch {
    return [];
  }
}
