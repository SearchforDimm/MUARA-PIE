/**
 * MUARA-PIE · scripts/seed-admin.ts
 * Membuat (atau memastikan) akun Admin awal lewat Supabase Auth Admin API.
 *
 * Kenapa tidak lewat seed.sql? Akun harus dibuat oleh Supabase Auth (hash
 * password, identitas, dsb.). INSERT manual ke auth.users rapuh dan tidak
 * didukung. app_metadata.role = 'admin' hanya bisa ditulis dengan secret key.
 *
 * Jalankan (sekali):
 *   1. Tambahkan sementara di apps/web/.env.local:
 *        ADMIN_EMAIL=email-asli-anda@domain.com
 *        ADMIN_INITIAL_PASSWORD=<min 12 karakter, simpan di password manager>
 *        ADMIN_NAMA=Nama Panggilan
 *   2. npm run seed:admin
 *   3. HAPUS baris ADMIN_INITIAL_PASSWORD dari .env.local.
 *
 * Idempoten: jika email sudah ada sebagai admin, password TIDAK diubah.
 */
import { createClient, type User } from '@supabase/supabase-js';

function gagal(pesan: string): never {
  console.error(`❌ ${pesan}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_INITIAL_PASSWORD;
  const nama = process.env.ADMIN_NAMA?.trim() || 'Admin MUARA';
  const domainSintetis = process.env.SYNTHETIC_EMAIL_DOMAIN ?? 'nelayan.muara.internal';

  if (!url || !secret) gagal('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY belum diisi di .env.local');
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) gagal('ADMIN_EMAIL tidak valid');
  if (email.endsWith(`@${domainSintetis}`)) gagal('Admin wajib memakai email asli (bukan domain sintetis)');

  const admin = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Cari user berdasarkan email (paginasi; jumlah user proyek ini kecil)
  let ada: User | undefined;
  for (let page = 1; !ada; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) gagal(`listUsers: ${error.message}`);
    ada = data.users.find((u) => u.email?.toLowerCase() === email);
    if (data.users.length < 200) break;
  }

  let userId: string;
  if (ada) {
    const { data: profil } = await admin.from('profiles').select('role').eq('id', ada.id).maybeSingle();
    if (profil && profil.role !== 'admin') {
      gagal(`Email ${email} sudah dipakai akun ber-peran "${profil.role}". Tidak diubah demi keamanan.`);
    }
    const { error } = await admin.auth.admin.updateUserById(ada.id, {
      app_metadata: { role: 'admin', kelompok_id: null },
    });
    if (error) gagal(`updateUserById: ${error.message}`);
    userId = ada.id;
    console.log(`ℹ️  Akun ${email} sudah ada -> role admin dipastikan (password tidak diubah).`);
  } else {
    if (!password || password.length < 12) gagal('ADMIN_INITIAL_PASSWORD wajib diisi, minimal 12 karakter');
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'admin' },
      user_metadata: { nama_panggilan: nama },
    });
    if (error || !data.user) gagal(`createUser: ${error?.message ?? 'tanpa user'}`);
    userId = data.user.id;
    console.log(`✅ Akun admin dibuat: ${email}`);
  }

  // Verifikasi: trigger on_auth_user_created harus sudah membuat baris profiles
  const { data: profil, error: errProfil } = await admin
    .from('profiles')
    .select('role, kelompok_id, no_hp_normalized')
    .eq('id', userId)
    .single();
  if (errProfil || profil?.role !== 'admin') {
    gagal(`Profil admin tidak sesuai: ${errProfil?.message ?? JSON.stringify(profil)}`);
  }
  console.log('✅ profiles.role = admin (dibuat otomatis oleh trigger)');

  const { data: mfa, error: errMfa } = await admin.auth.admin.mfa.listFactors({ userId });
  if (errMfa) gagal(`listFactors: ${errMfa.message}`);
  const totpAktif = mfa.factors.some((f) => f.factor_type === 'totp' && f.status === 'verified');
  console.log(
    totpAktif
      ? '✅ TOTP sudah terdaftar'
      : '⚠️  TOTP belum terdaftar. Wajar untuk sekarang: daftarkan di alur login admin (Fase 4).\n' +
          '    Sampai itu, sesi admin = aal1 dan RLS SENGAJA menolak semua akses data admin.',
  );
}

main().catch((e: unknown) => gagal(e instanceof Error ? e.message : String(e)));
