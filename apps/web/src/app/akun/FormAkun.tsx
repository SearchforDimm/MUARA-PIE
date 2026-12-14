'use client';
import { useActionState } from 'react';
import { STATUS_AWAL } from '@/lib/aksi';
import { PesanAksi, TombolKirim } from '@/components/Formulir';
import { gantiPin, ubahNama } from './actions';

export function FormNama({ nama }: { nama: string }) {
  const [status, aksi] = useActionState(ubahNama, STATUS_AWAL);
  return (
    <form action={aksi} className="space-y-3">
      <div>
        <label htmlFor="nama" className="label-isian">
          Nama panggilan
        </label>
        <input id="nama" name="nama" className="isian" defaultValue={nama} maxLength={40} required />
      </div>
      <PesanAksi status={status} />
      <TombolKirim className="tombol tombol-kedua">Simpan nama</TombolKirim>
    </form>
  );
}

export function FormGantiPin() {
  const [status, aksi] = useActionState(gantiPin, STATUS_AWAL);
  return (
    <form action={aksi} className="space-y-3">
      {[
        ['pin_lama', 'PIN lama', 'current-password'],
        ['pin_baru', 'PIN baru', 'new-password'],
        ['pin_ulang', 'Ulangi PIN baru', 'new-password'],
      ].map(([n, l, ac]) => (
        <div key={n}>
          <label htmlFor={n} className="label-isian">
            {l}
          </label>
          <input id={n} name={n} className="isian tracking-[0.4em]" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete={ac} required />
        </div>
      ))}
      <PesanAksi status={status} />
      <TombolKirim className="tombol tombol-kedua">Ganti PIN</TombolKirim>
    </form>
  );
}
