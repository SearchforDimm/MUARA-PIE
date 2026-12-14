'use client';
import { useActionState } from 'react';
import { STATUS_AWAL, type StatusAksi } from '@/lib/aksi';
import { PesanAksi, TombolKirim } from './Formulir';

export function FormPerahu({ aksi }: { aksi: (s: StatusAksi, fd: FormData) => Promise<StatusAksi> }) {
  const [status, kirim] = useActionState(aksi, STATUS_AWAL);
  return (
    <form action={kirim} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="nama-perahu" className="label-isian">
            Nama perahu
          </label>
          <input id="nama-perahu" name="nama" className="isian" maxLength={40} required />
        </div>
        <div>
          <label htmlFor="kelas" className="label-isian">
            Jenis
          </label>
          <select id="kelas" name="kelas" className="isian" defaultValue="jukung">
            <option value="jukung">Jukung</option>
            <option value="sekoci">Sekoci</option>
            <option value="payang">Payang</option>
            <option value="lainnya">Lainnya</option>
          </select>
        </div>
        <div>
          <label htmlFor="panjang_m" className="label-isian">
            Panjang (m)
          </label>
          <input id="panjang_m" name="panjang_m" className="isian" inputMode="decimal" placeholder="12" required />
        </div>
        <div>
          <label htmlFor="lebar_m" className="label-isian">
            Lebar (m)
          </label>
          <input id="lebar_m" name="lebar_m" className="isian" inputMode="decimal" placeholder="1,3" required />
        </div>
      </div>
      <PesanAksi status={status} />
      <TombolKirim className="tombol tombol-kedua">Simpan perahu</TombolKirim>
    </form>
  );
}
