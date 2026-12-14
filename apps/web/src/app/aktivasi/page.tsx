import type { Metadata } from 'next';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { adaSupabase } from '@/lib/env';
import { FormAktivasi } from './FormAktivasi';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Aktifkan akun' };

export default async function HalamanAktivasi({ searchParams }: PageProps<'/aktivasi'>) {
  if (!adaSupabase()) return <AkunBelumAktif />;
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="font-display text-[2.6rem] font-bold leading-none">Aktifkan akun</h1>
      <p className="mt-2 mb-5">
        Masukkan kode undangan dari ketua kelompok (atau dari admin untuk ketua dan mitra SAR). Kode berlaku 72 jam dan hanya untuk nomor HP
        yang diundang.
      </p>
      <FormAktivasi kode={typeof sp.kode === 'string' ? sp.kode : undefined} hp={typeof sp.hp === 'string' ? sp.hp : undefined} />
      <p className="mt-4 text-[0.95rem] text-redup">PIN tidak pernah disimpan dalam bentuk aslinya, dan tidak bisa dilihat ketua maupun admin.</p>
    </div>
  );
}
