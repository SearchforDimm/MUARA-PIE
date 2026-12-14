import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { env } from '../env';

/**
 * Client ber-JWT pengguna (tunduk RLS). Dipakai di Server Component, Server Action,
 * dan Route Handler. Di Server Component cookie tidak bisa ditulis: refresh token
 * ditangani src/proxy.ts.
 */
export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(daftar) {
        try {
          for (const { name, value, options } of daftar) cookieStore.set(name, value, options);
        } catch {
          // dipanggil dari Server Component: abaikan, proxy yang menyegarkan sesi
        }
      },
    },
  });
}
