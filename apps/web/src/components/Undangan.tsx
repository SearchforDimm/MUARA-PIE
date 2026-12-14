'use client';
import { useActionState } from 'react';
import { STATUS_AWAL, type StatusAksi } from '@/lib/aksi';
import { tampilHp, waktuLengkap } from '@/lib/format';
import { PesanAksi, TombolKirim } from './Formulir';

interface Props {
  aksi: (s: StatusAksi, fd: FormData) => Promise<StatusAksi>;
  situs: string;
  peran?: { nilai: string; label: string }[];
  kelompok?: { id: string; nama: string }[];
}

/** Form undangan + tampilan kode sekali pakai dengan tautan kirim lewat WhatsApp. */
export function FormUndangan({ aksi, situs, peran, kelompok }: Props) {
  const [status, kirim] = useActionState(aksi, STATUS_AWAL);
  const d = status.data;
  const tautan = d ? `${situs}/aktivasi?kode=${encodeURIComponent(d.kode)}&hp=${encodeURIComponent(tampilHp(d.hp))}` : '';
  const teks = d
    ? `Undangan MUARA (kondisi plawangan Puger). Buka ${tautan} lalu buat PIN 6 angka. Kode: ${d.kode}. Berlaku sampai ${waktuLengkap(d.berlaku)}.`
    : '';
  return (
    <div className="space-y-3">
      <form action={kirim} className="space-y-3">
        {peran && (
          <div>
            <label htmlFor="peran" className="label-isian">
              Peran
            </label>
            <select id="peran" name="peran" className="isian">
              {peran.map((p) => (
                <option key={p.nilai} value={p.nilai}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {kelompok && (
          <div>
            <label htmlFor="kelompok_id" className="label-isian">
              Kelompok (untuk ketua)
            </label>
            <select id="kelompok_id" name="kelompok_id" className="isian">
              {kelompok.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="hp-undang" className="label-isian">
            Nomor HP yang diundang
          </label>
          <input id="hp-undang" name="hp" className="isian" inputMode="tel" placeholder="0812 3456 7890" required />
        </div>
        <div>
          <label htmlFor="catatan-undang" className="label-isian">
            Catatan untuk diri sendiri (opsional)
          </label>
          <input id="catatan-undang" name="catatan" className="isian" maxLength={120} placeholder="mis. nama perahu" />
        </div>
        <TombolKirim className="tombol">Buat kode undangan</TombolKirim>
      </form>
      <PesanAksi status={status} />
      {d && (
        <div className="rounded-2xl border-2 border-lambung bg-white p-4">
          <p className="text-redup">Kode untuk {tampilHp(d.hp)}</p>
          <p className="font-display text-[2.6rem] font-bold tracking-[0.15em]">{d.kode}</p>
          <p className="text-[0.95rem]">Berlaku sampai {waktuLengkap(d.berlaku)}. Kode tidak disimpan, catat atau kirim sekarang.</p>
          <a
            className="tombol mt-3"
            href={`https://wa.me/${d.hp}?text=${encodeURIComponent(teks)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Kirim lewat WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}
