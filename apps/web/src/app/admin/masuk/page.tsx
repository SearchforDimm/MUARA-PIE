import type { Metadata } from 'next';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { adaSupabase } from '@/lib/env';
import { FormMasukAdmin } from './FormMasukAdmin';

export const metadata: Metadata = { title: 'Masuk admin' };

export default function HalamanMasukAdmin() {
  if (!adaSupabase()) return <AkunBelumAktif />;
  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-[2.6rem] font-bold leading-none">Masuk admin</h1>
      <p className="mb-5 mt-2">Langkah 1 dari 2: email dan password. Setelah itu kode 2FA dari aplikasi autentikator.</p>
      <FormMasukAdmin />
    </div>
  );
}
