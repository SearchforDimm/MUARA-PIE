'use client';
import { useActionState } from 'react';
import { STATUS_AWAL } from '@/lib/aksi';
import { PesanAksi, TombolKirim } from '@/components/Formulir';
import { aktivasi } from '../akun/actions';

export function FormAktivasi({ kode, hp }: { kode?: string; hp?: string }) {
  const [status, aksi] = useActionState(aktivasi, STATUS_AWAL);
  return (
    <form action={aksi} className="space-y-4">
      <div>
        <label htmlFor="kode" className="label-isian">
          Kode undangan
        </label>
        <input id="kode" name="kode" className="isian uppercase tracking-[0.2em]" defaultValue={kode} placeholder="ABCD-2345" autoComplete="one-time-code" required />
      </div>
      <div>
        <label htmlFor="hp" className="label-isian">
          Nomor HP yang diundang
        </label>
        <input id="hp" name="hp" className="isian" inputMode="tel" autoComplete="tel" defaultValue={hp} placeholder="0812 3456 7890" required />
      </div>
      <div>
        <label htmlFor="nama" className="label-isian">
          Nama panggilan
        </label>
        <input id="nama" name="nama" className="isian" maxLength={40} placeholder="Pak Darman" required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="pin" className="label-isian">
            Buat PIN 6 angka
          </label>
          <input id="pin" name="pin" className="isian tracking-[0.4em]" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" required />
        </div>
        <div>
          <label htmlFor="pin_ulang" className="label-isian">
            Ulangi PIN
          </label>
          <input id="pin_ulang" name="pin_ulang" className="isian tracking-[0.4em]" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" required />
        </div>
      </div>
      <PesanAksi status={status} />
      <TombolKirim className="tombol w-full" menunggu="Mengaktifkan…">
        Aktifkan akun
      </TombolKirim>
    </form>
  );
}
