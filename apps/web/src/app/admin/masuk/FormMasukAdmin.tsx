'use client';
import { useActionState } from 'react';
import { STATUS_AWAL } from '@/lib/aksi';
import { PesanAksi, TombolKirim } from '@/components/Formulir';
import { masukAdmin } from '../actions';

export function FormMasukAdmin() {
  const [status, aksi] = useActionState(masukAdmin, STATUS_AWAL);
  return (
    <form action={aksi} className="space-y-4">
      <div>
        <label htmlFor="email" className="label-isian">
          Email
        </label>
        <input id="email" name="email" type="email" className="isian" autoComplete="username" required />
      </div>
      <div>
        <label htmlFor="password" className="label-isian">
          Password
        </label>
        <input id="password" name="password" type="password" className="isian" autoComplete="current-password" required />
      </div>
      <PesanAksi status={status} />
      <TombolKirim className="tombol w-full" menunggu="Memeriksa…">
        Lanjut
      </TombolKirim>
    </form>
  );
}
