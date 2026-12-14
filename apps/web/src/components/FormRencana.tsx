'use client';
import { useActionState, useMemo, useState } from 'react';
import { LABEL_TINGKAT, type Tingkat } from '@muara/physics';
import type { StatusAksi } from '@/lib/aksi';
import { STATUS_AWAL } from '@/lib/aksi';
import { isoKeWibLokal, jamWib, sekarangMs, wibLokalKeIso } from '@/lib/format';
import { ZONA } from '@/lib/melaut';
import { PesanAksi, TombolKirim } from './Formulir';

export interface JamRingkas {
  waktu: string;
  tingkat: number;
  fase: string;
}

interface Props {
  aksi: (s: StatusAksi, fd: FormData) => Promise<StatusAksi>;
  perahu: { id: string; nama: string }[];
  ramalan: JamRingkas[];
  /** untuk ketua: pilih anggota */
  anggota?: { id: string; nama: string }[];
  judulTombol?: string;
}

function bulatkanJam(ms: number) {
  return Math.ceil(ms / 1800_000) * 1800_000;
}

export function FormRencana({ aksi, perahu, ramalan, anggota, judulTombol = 'Catat berangkat' }: Props) {
  const [status, kirim] = useActionState(aksi, STATUS_AWAL);
  const [berangkat, setBerangkat] = useState(() => isoKeWibLokal(new Date(bulatkanJam(sekarangMs())).toISOString()));
  const [pulang, setPulang] = useState(() => isoKeWibLokal(new Date(bulatkanJam(sekarangMs()) + 7 * 3600_000).toISOString()));

  const kondisi = useMemo(() => {
    if (!berangkat) return null;
    const t = Math.floor(Date.parse(wibLokalKeIso(berangkat)) / 3600_000) * 3600_000;
    const i = ramalan.findIndex((j) => Date.parse(j.waktu) === t);
    if (i < 0) return null;
    const j = ramalan[i];
    const lebihTenang = j.tingkat > 2 ? ramalan.slice(i + 1).find((x) => x.tingkat <= 2) : null;
    return { j, lebihTenang };
  }, [berangkat, ramalan]);

  return (
    <form action={kirim} className="space-y-4">
      {anggota && (
        <div>
          <label htmlFor="nelayan_id" className="label-isian">
            Anggota yang berangkat
          </label>
          <select id="nelayan_id" name="nelayan_id" className="isian" required>
            {anggota.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nama}
              </option>
            ))}
          </select>
        </div>
      )}
      {perahu.length > 0 && (
        <div>
          <label htmlFor="perahu_id" className="label-isian">
            Perahu
          </label>
          <select id="perahu_id" name="perahu_id" className="isian">
            {perahu.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama}
              </option>
            ))}
            <option value="">Tidak dicatat</option>
          </select>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="jumlah_awak" className="label-isian">
            Jumlah awak
          </label>
          <input id="jumlah_awak" name="jumlah_awak" type="number" min={1} max={30} defaultValue={2} className="isian" required />
        </div>
        <div>
          <label htmlFor="jam_berangkat" className="label-isian">
            Berangkat (WIB)
          </label>
          <input id="jam_berangkat" name="jam_berangkat" type="datetime-local" className="isian" value={berangkat} onChange={(e) => setBerangkat(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="perkiraan_pulang" className="label-isian">
            Perkiraan pulang (WIB)
          </label>
          <input id="perkiraan_pulang" name="perkiraan_pulang" type="datetime-local" className="isian" value={pulang} onChange={(e) => setPulang(e.target.value)} required />
        </div>
      </div>
      {kondisi && (
        <p data-tingkat={kondisi.j.tingkat} className="rounded-xl border-2 border-lambung bg-white px-4 py-3" aria-live="polite">
          <span className="bg-tk mr-2 inline-block rounded-full px-2.5 py-0.5 font-bold">{LABEL_TINGKAT[kondisi.j.tingkat as Tingkat]}</span>
          kondisi plawangan pukul {jamWib(kondisi.j.waktu)} (air {kondisi.j.fase}).
          {kondisi.lebihTenang ? ` Relatif lebih tenang mulai sekitar ${jamWib(kondisi.lebihTenang.waktu)}.` : ''}
        </p>
      )}
      <fieldset>
        <legend className="label-isian">Zona tujuan (kasar, bukan GPS)</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {ZONA.map((z, i) => (
            <label key={z} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-garis bg-white px-3 has-[:checked]:border-lambung has-[:checked]:bg-sinyal-muda">
              <input type="radio" name="zona" value={z} defaultChecked={i === 1} className="h-5 w-5 accent-[#0e2a47]" />
              {z}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="keterangan_zona" className="label-isian">
            Keterangan tujuan (opsional)
          </label>
          <input id="keterangan_zona" name="keterangan_zona" className="isian" maxLength={24} placeholder="sekitar Nusa Barong" />
        </div>
        <div>
          <label htmlFor="kontak_darurat" className="label-isian">
            Kontak darurat keluarga (opsional)
          </label>
          <input id="kontak_darurat" name="kontak_darurat" className="isian" inputMode="tel" placeholder="0812…" />
        </div>
      </div>
      <PesanAksi status={status} />
      <TombolKirim className="tombol w-full sm:w-auto">{judulTombol}</TombolKirim>
    </form>
  );
}
