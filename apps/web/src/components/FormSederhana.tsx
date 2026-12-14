'use client';
import { useActionState, type ReactNode } from 'react';
import { STATUS_AWAL, type StatusAksi } from '@/lib/aksi';
import { PesanAksi, TombolKirim } from './Formulir';

/** Formulir server action generik dengan pesan hasil. */
export function FormSederhana({ aksi, tombol, children }: { aksi: (s: StatusAksi, fd: FormData) => Promise<StatusAksi>; tombol: string; children: ReactNode }) {
  const [status, kirim] = useActionState(aksi, STATUS_AWAL);
  return (
    <form action={kirim} className="space-y-3">
      {children}
      <PesanAksi status={status} />
      <TombolKirim className="tombol">{tombol}</TombolKirim>
    </form>
  );
}
