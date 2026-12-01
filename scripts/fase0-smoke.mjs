// Fase 0 smoke test — jalankan: npm run smoke:fase0
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const domain = process.env.SYNTHETIC_EMAIL_DOMAIN ?? 'nelayan.muara.internal';

if (!url || !pub || !secret) {
  console.error('❌ ENV belum lengkap (cek apps/web/.env.local)');
  process.exit(1);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, secret, opts); // bypass RLS — server only
const publik = createClient(url, pub, opts);   // tunduk RLS

let ok = true;
const check = (nama, lulus, detail = '') => {
  console.log(`${lulus ? '✅' : '❌'} ${nama}${detail ? ' — ' + detail : ''}`);
  if (!lulus) ok = false;
};

// 1) Sign-up publik harus ditolak
const probe = await publik.auth.signUp({
  email: `probe${Date.now()}@${domain}`,
  password: randomBytes(32).toString('hex'),
});
check(
  'Public sign-up dimatikan',
  !!probe.error,
  probe.error?.message ?? 'signUp BERHASIL → matikan "Allow new users to sign up"!'
);
if (!probe.error && probe.data.user) {
  await admin.auth.admin.deleteUser(probe.data.user.id);
}

// 2) createUser dengan email sintetis + app_metadata (hanya bisa via secret key)
const email = `62800${Date.now().toString().slice(-8)}@${domain}`;
const password = randomBytes(32).toString('hex'); // meniru derivedPassword 64-hex

const { data: dibuat, error: errBuat } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true, // tidak ada email yang dikirim ke domain sintetis
  app_metadata: { role: 'nelayan', kelompok_id: null },
});
check('createUser email sintetis diterima', !errBuat, errBuat?.message ?? email);

if (dibuat?.user) {
  // 3) Login & periksa klaim JWT
  const { data: sesi, error: errLogin } = await publik.auth.signInWithPassword({ email, password });
  check('Login dengan password 64-hex', !errLogin, errLogin?.message);

  if (sesi?.session) {
    const p = JSON.parse(
      Buffer.from(sesi.session.access_token.split('.')[1], 'base64url').toString()
    );
    check(
      'JWT app_metadata.role = nelayan',
      p.app_metadata?.role === 'nelayan',
      JSON.stringify(p.app_metadata)
    );
    check('JWT role Postgres = authenticated', p.role === 'authenticated', p.role);
    console.log(
      `   aal=${p.aal} | token kedaluwarsa dalam ${Math.round((p.exp * 1000 - Date.now()) / 60000)} menit`
    );
  }

  // 4) Bersihkan user uji
  const { error: errHapus } = await admin.auth.admin.deleteUser(dibuat.user.id);
  check('User uji dihapus', !errHapus, errHapus?.message);
}

process.exit(ok ? 0 : 1);