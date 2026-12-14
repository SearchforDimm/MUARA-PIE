import type { Metadata } from 'next';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { PenyegarOtomatis } from '@/components/PenyegarOtomatis';
import { wajibPeran } from '@/lib/auth';
import { adaSupabase } from '@/lib/env';
import { durasi, tampilHp, waktuLengkap, sekarangMs } from '@/lib/format';
import { supabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Terlambat pulang' };

export default async function HalamanSar() {
  if (!adaSupabase()) return <AkunBelumAktif />;
  await wajibPeran('sar');
  const sb = await supabaseServer();
  // RLS: mitra SAR hanya bisa membaca rencana yang terlambat / lewat perkiraan pulang
  const { data } = await sb
    .from('rencana_melaut')
    .select('id, jam_berangkat, perkiraan_pulang, jumlah_awak, zona_tujuan, kontak_darurat, nelayan:profiles!nelayan_id(nama_panggilan, no_hp_normalized), perahu(nama, kelas, panjang_m)')
    .order('perkiraan_pulang');
  const sekarang = sekarangMs();
  type Baris = {
    id: string;
    jam_berangkat: string;
    perkiraan_pulang: string;
    jumlah_awak: number;
    zona_tujuan: string;
    kontak_darurat: string | null;
    nelayan: { nama_panggilan: string; no_hp_normalized: string | null } | null;
    perahu: { nama: string; kelas: string; panjang_m: number } | null;
  };
  const daftar = (data ?? []) as unknown as Baris[];
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-redup">Mitra SAR, akses lihat saja</p>
          <h1 className="font-display text-[2.6rem] font-bold leading-none">Terlambat pulang</h1>
        </div>
        <PenyegarOtomatis terlambat={daftar.map((r) => ({ id: r.id, teks: `${r.nelayan?.nama_panggilan ?? 'Nelayan'}, ${r.jumlah_awak} awak` }))} />
      </header>
      {daftar.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-[1.15rem]">Tidak ada perahu yang terlambat pulang saat ini.</p>
      ) : (
        <ul className="space-y-4">
          {daftar.map((r) => (
            <li key={r.id} className="rounded-2xl border-l-8 border-t4 bg-white p-5">
              <p className="font-display text-[1.8rem] font-bold leading-tight">
                {r.perahu ? `${r.perahu.kelas} "${r.perahu.nama}", ` : ''}
                {r.jumlah_awak} awak
              </p>
              <p>
                Nakhoda {r.nelayan?.nama_panggilan ?? '–'} ({tampilHp(r.nelayan?.no_hp_normalized)}). Berangkat {waktuLengkap(r.jam_berangkat)}, rencana
                pulang {waktuLengkap(r.perkiraan_pulang)}, terlambat {durasi(sekarang - Date.parse(r.perkiraan_pulang))}.
              </p>
              <p>Zona tujuan: {r.zona_tujuan}.</p>
              <p className="mt-3 flex flex-wrap gap-3">
                {r.nelayan?.no_hp_normalized && (
                  <a className="tombol" href={`tel:+${r.nelayan.no_hp_normalized}`}>
                    Telepon nakhoda
                  </a>
                )}
                {r.kontak_darurat && (
                  <a className="tombol tombol-kedua" href={`tel:+${r.kontak_darurat}`}>
                    Telepon keluarga
                  </a>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
