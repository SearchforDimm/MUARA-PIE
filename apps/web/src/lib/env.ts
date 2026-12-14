/**
 * Variabel lingkungan. Aplikasi publik (Kondisi, Peta, Bukti) TETAP jalan tanpa
 * Supabase: data gelombang diambil langsung dari Open-Meteo dan pasut dari file BIG
 * yang dibundel. Fitur akun (Melaut, Kelompok, Admin) butuh Supabase.
 */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? '',
  pinPepper: process.env.PIN_AUTH_PEPPER ?? '',
  cronSecret: process.env.CRON_SECRET ?? '',
  syntheticDomain: process.env.SYNTHETIC_EMAIL_DOMAIN ?? 'nelayan.muara.internal',
  bmkgAutoSync: process.env.BMKG_AUTO_SYNC === 'true',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
};

export const adaSupabase = (): boolean => !!(env.supabaseUrl && env.supabasePublishableKey);
export const adaSupabaseServer = (): boolean => adaSupabase() && !!env.supabaseSecretKey;
