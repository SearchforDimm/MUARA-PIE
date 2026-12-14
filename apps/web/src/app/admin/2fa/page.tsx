import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { ambilSesi } from '@/lib/auth';
import { adaSupabase } from '@/lib/env';
import { Verifikasi2fa } from './Verifikasi2fa';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Verifikasi 2FA' };

export default async function Halaman2fa() {
  if (!adaSupabase()) return <AkunBelumAktif />;
  const sesi = await ambilSesi();
  if (sesi?.peran !== 'admin') redirect('/admin/masuk');
  if (sesi.aal === 'aal2') redirect('/admin');
  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-[2.6rem] font-bold leading-none">Verifikasi 2FA</h1>
      <p className="mb-5 mt-2">Langkah 2 dari 2. Tanpa 2FA, database menolak semua akses data admin.</p>
      <Verifikasi2fa />
    </div>
  );
}
