import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env } from '../env';

/**
 * Client SECRET KEY (bypass RLS). HANYA untuk: pipeline data, aktivasi akun,
 * proteksi brute-force PIN. Jangan dipakai untuk route operasional nelayan/ketua,
 * supaya pemisahan kewenangan di RLS tetap berlaku.
 */
export function supabaseAdmin() {
  return createClient(env.supabaseUrl, env.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Client anon tanpa cookie: untuk data publik (skenario, BMKG, pasut, ramalan). */
export function supabasePublik() {
  return createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
