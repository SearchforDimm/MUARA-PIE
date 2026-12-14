/**
 * MUARA-PIE · scripts/seed-demo.ts
 * Membuat akun demo untuk setiap peran (admin, ketua, nelayan, mitra SAR) di kelompok
 * "KUB Demo Puger Kulon", lengkap dengan perahu contoh. Idempoten: aman dijalankan ulang.
 *
 * Jalankan:  npm run seed:demo
 * Prasyarat: npm run db:push sudah jalan (kelompok demo dari seed.sql), dan apps/web/.env.local
 *            berisi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
 *            SUPABASE_SECRET_KEY, PIN_AUTH_PEPPER (sama dengan di Vercel).
 *
 * Admin demo langsung didaftarkan TOTP 2FA. Kode rahasia TOTP-nya ditulis ke README.md
 * (menggantikan teks TOTP_BELUM_DIBUAT) supaya juri bisa memasukkannya ke Google Authenticator.
 * Opsi --reset-2fa: hapus 2FA admin demo lalu daftarkan ulang (kode rahasia baru).
 */
import { createHmac } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

// ---------------------------------------------------------------- Akun demo (sama dengan README)
const KELOMPOK_DEMO = '00000000-0000-4000-8000-000000000001'; // KUB Demo Puger Kulon (supabase/seed.sql)
const PIN_DEMO = '582014';

const AKUN_HP = [
  { peran: 'ketua', hp: '08000000011', nama: 'Mas Rizal (demo)', kelompok: KELOMPOK_DEMO, perahu: null },
  {
    peran: 'nelayan',
    hp: '08000000001',
    nama: 'Pak Darman (demo)',
    kelompok: KELOMPOK_DEMO,
    perahu: { nama: 'Sumber Rejeki', kelas: 'jukung', panjang_m: 12, lebar_m: 1.3 },
  },
  {
    peran: 'nelayan',
    hp: '08000000002',
    nama: 'Pak Sholeh (demo)',
    kelompok: KELOMPOK_DEMO,
    perahu: { nama: 'Barokah', kelas: 'jukung', panjang_m: 11, lebar_m: 1.2 },
  },
  { peran: 'sar', hp: '08000000021', nama: 'Pos SAR (demo)', kelompok: null, perahu: null },
] as const;

const ADMIN_DEMO = { email: 'admin.demo@muarapie.vercel.app', password: 'MuaraDemo-2027!', nama: 'Admin Demo' };

// ---------------------------------------------------------------- Lingkungan
function gagal(pesan: string): never {
  console.error(`❌ ${pesan}`);
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publik = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const pepper = process.env.PIN_AUTH_PEPPER ?? '';
const domain = process.env.SYNTHETIC_EMAIL_DOMAIN ?? 'nelayan.muara.internal';
if (!url || !publik || !secret) gagal('Isi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY di apps/web/.env.local');
if (!/^[0-9a-f]{64}$/i.test(pepper)) gagal('PIN_AUTH_PEPPER harus 64 karakter hex (sama persis dengan di Vercel)');
const resetMfa = process.argv.includes('--reset-2fa');

const opsi = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secret, opsi);

// ---------------------------------------------------------------- Sama persis dengan apps/web/src/lib/auth.ts
function normalisasiHp(p: string): string {
  const d = p.replace(/[^0-9]/g, '');
  if (/^628[0-9]{7,11}$/.test(d)) return d;
  if (/^08[0-9]{7,11}$/.test(d)) return `62${d.slice(1)}`;
  if (/^8[0-9]{7,11}$/.test(d)) return `62${d}`;
  gagal(`Nomor HP tidak valid: ${p}`);
}
const passwordTurunan = (hp: string, pin: string) =>
  createHmac('sha256', Buffer.from(pepper, 'hex')).update(`${hp}:${pin}`).digest('hex');

// ---------------------------------------------------------------- TOTP (RFC 6238, SHA-1, 6 digit, 30 detik)
function base32KeBuffer(s: string): Buffer {
  const abjad = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bit = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) {
    const v = abjad.indexOf(c);
    if (v < 0) continue;
    bit += v.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bit.length; i += 8) bytes.push(parseInt(bit.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
export function kodeTotp(rahasiaBase32: string, waktuMs = Date.now()): string {
  const langkah = Math.floor(waktuMs / 1000 / 30);
  const pencacah = Buffer.alloc(8);
  pencacah.writeBigUInt64BE(BigInt(langkah));
  const h = createHmac('sha1', base32KeBuffer(rahasiaBase32)).update(pencacah).digest();
  const o = h[h.length - 1] & 0x0f;
  const angka = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(angka % 1_000_000).padStart(6, '0');
}

// ---------------------------------------------------------------- Helper
async function cariUser(email: string): Promise<User | undefined> {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) gagal(`listUsers: ${error.message}`);
    const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u || data.users.length < 200) return u;
  }
}

async function pastikanUser(
  email: string,
  password: string,
  appMeta: Record<string, unknown>,
  nama: string,
): Promise<string> {
  const ada = await cariUser(email);
  if (ada) {
    const { error } = await admin.auth.admin.updateUserById(ada.id, {
      password,
      app_metadata: appMeta,
      user_metadata: { nama_panggilan: nama },
    });
    if (error) gagal(`update ${email}: ${error.message}`);
    await admin.from('profiles').update({ nama_panggilan: nama, aktif: true }).eq('id', ada.id);
    return ada.id;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: appMeta,
    user_metadata: { nama_panggilan: nama },
  });
  if (error || !data.user) gagal(`createUser ${email}: ${error?.message}`);
  return data.user.id;
}

async function pastikanPerahu(sb: SupabaseClient, pemilik: string, p: { nama: string; kelas: string; panjang_m: number; lebar_m: number }) {
  const { data } = await sb.from('perahu').select('id').eq('pemilik_id', pemilik).eq('nama', p.nama).maybeSingle();
  if (data) return;
  const { error } = await sb.from('perahu').insert({ ...p, pemilik_id: pemilik, sumber_ukuran: 'manual' });
  if (error) gagal(`perahu ${p.nama}: ${error.message}`);
}

// ---------------------------------------------------------------- Jalankan
async function main() {
  const { data: kel } = await admin.from('kelompok').select('id, nama').eq('id', KELOMPOK_DEMO).maybeSingle();
  if (!kel) gagal('Kelompok demo belum ada. Jalankan dulu: npm run db:push');
  console.log(`Kelompok: ${kel.nama}`);

  for (const a of AKUN_HP) {
    const hp = normalisasiHp(a.hp);
    const id = await pastikanUser(
      `${hp}@${domain}`,
      passwordTurunan(hp, PIN_DEMO),
      { role: a.peran, kelompok_id: a.kelompok, no_hp: hp },
      a.nama,
    );
    if (a.perahu) await pastikanPerahu(admin, id, a.perahu);
    console.log(`✅ ${a.peran.padEnd(7)} ${a.hp}  PIN ${PIN_DEMO}  ${a.nama}`);
  }

  // Admin + 2FA
  const adminId = await pastikanUser(ADMIN_DEMO.email, ADMIN_DEMO.password, { role: 'admin', kelompok_id: null }, ADMIN_DEMO.nama);
  console.log(`✅ admin   ${ADMIN_DEMO.email}  password ${ADMIN_DEMO.password}`);

  const { data: faktor, error: errF } = await admin.auth.admin.mfa.listFactors({ userId: adminId });
  if (errF) gagal(`listFactors: ${errF.message}`);
  const sudah = faktor.factors.filter((f) => f.factor_type === 'totp');
  if (sudah.some((f) => f.status === 'verified') && !resetMfa) {
    console.log('ℹ️  2FA admin demo sudah terdaftar. Kode rahasia lama tetap berlaku (lihat README).');
    console.log('    Untuk membuat kode rahasia baru: npm run seed:demo -- --reset-2fa');
  } else {
    for (const f of sudah) await admin.auth.admin.mfa.deleteFactor({ userId: adminId, id: f.id });
    const klien = createClient(url!, publik!, opsi);
    const { error: errMasuk } = await klien.auth.signInWithPassword({ email: ADMIN_DEMO.email, password: ADMIN_DEMO.password });
    if (errMasuk) gagal(`login admin demo: ${errMasuk.message}`);
    const { data: daftar, error: errDaftar } = await klien.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'MUARA admin demo' });
    if (errDaftar || !daftar) gagal(`enroll 2FA: ${errDaftar?.message}`);
    const rahasia = daftar.totp.secret;
    const { error: errVerif } = await klien.auth.mfa.challengeAndVerify({ factorId: daftar.id, code: kodeTotp(rahasia) });
    if (errVerif) gagal(`verifikasi 2FA: ${errVerif.message}`);
    await klien.auth.signOut();
    console.log(`✅ 2FA admin demo aktif. Kode rahasia TOTP: ${rahasia}`);

    const readme = join(import.meta.dirname, '..', 'README.md');
    try {
      const isi = readFileSync(readme, 'utf8');
      const baru = isi.replace(/`(?:TOTP_BELUM_DIBUAT|[A-Z2-7]{16,})`(?=\s*<!-- totp-admin-demo -->)/, `\`${rahasia}\``);
      if (baru !== isi) {
        writeFileSync(readme, baru);
        console.log('   README.md diperbarui dengan kode rahasia ini.');
      } else {
        console.log('   Tempel kode rahasia ini ke README.md bagian "Akun demo".');
      }
    } catch {
      console.log('   Tempel kode rahasia ini ke README.md bagian "Akun demo".');
    }
  }
  console.log('\nSelesai. Masuk di https://muarapie.vercel.app/akun (HP + PIN) atau /admin/masuk (admin).');
}

main().catch((e: unknown) => gagal(e instanceof Error ? e.message : String(e)));
