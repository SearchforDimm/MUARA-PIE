'use client';
import { useActionState } from 'react';
import { STATUS_AWAL } from '@/lib/aksi';
import { PesanAksi, TombolKirim } from '@/components/Formulir';
import { masuk } from './actions';

export function FormMasuk() {
  const [status, aksi] = useActionState(masuk, STATUS_AWAL);
  return (
    <form action={aksi} className="space-y-4">
      <div>
        <label htmlFor="hp" className="label-isian">
          Nomor HP
        </label>
        <input id="hp" name="hp" className="isian" inputMode="tel" autoComplete="tel" placeholder="0812 3456 7890" required />
      </div>
      <div>
        <label htmlFor="pin" className="label-isian">
          PIN 6 angka
        </label>
        <input id="pin" name="pin" className="isian tracking-[0.4em]" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="current-password" required />
      </div>
      <PesanAksi status={status} />
      <TombolKirim className="tombol w-full" menunggu="Memeriksa…">
        Masuk
      </TombolKirim>
    </form>
  );
}
