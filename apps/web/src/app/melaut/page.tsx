import type { Metadata } from 'next';
import Link from 'next/link';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { FormPerahu } from '@/components/FormPerahu';
import { FormRencana } from '@/components/FormRencana';
import { LencanaTingkat } from '@/components/Tingkat';
import { wajibPeran } from '@/lib/auth';
import { adaSupabase } from '@/lib/env';
import { angka, durasi, hariWib, jamWib, waktuLengkap, sekarangMs } from '@/lib/format';
import { NAMA_STATUS, statusTampil } from '@/lib/melaut';
import { ramalanRingkas } from '@/lib/ramalan-ringkas';
import { supabaseServer } from '@/lib/supabase/server';
import { batalkan, catatRencana, hapusPerahu, perpanjang, simpanPerahu, ubahStatus } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Melaut' };

const NAMA_KELAS: Record<string, string> = { jukung: 'Jukung', sekoci: 'Sekoci', payang: 'Payang', lainnya: 'Perahu' };

export default async function HalamanMelaut() {
  if (!adaSupabase()) return <AkunBelumAktif />;
  const sesi = await wajibPeran('nelayan', 'ketua');
  const sb = await supabaseServer();
  const [{ data: perahu }, { data: rencana }, { data: kelompok }, ramalan] = await Promise.all([
    sb.from('perahu').select('id, nama, kelas, panjang_m, lebar_m').eq('pemilik_id', sesi.userId).order('created_at'),
    sb
      .from('rencana_melaut')
      .select('id, status, jam_berangkat, perkiraan_pulang, pulang_at, jumlah_awak, zona_tujuan, perahu_id, dicatat_oleh')
      .eq('nelayan_id', sesi.userId)
      .order('jam_berangkat', { ascending: false })
      .limit(15),
    sb.from('kelompok').select('nama, desa, nama_pos_sar, kontak_pos_sar').maybeSingle(),
    ramalanRingkas(),
  ]);
  const sekarang = sekarangMs();
  const aktif = (rencana ?? []).filter((r) => r.status !== 'pulang');
  const riwayat = (rencana ?? []).filter((r) => r.status === 'pulang').slice(0, 10);
  const namaPerahu = new Map((perahu ?? []).map((p) => [p.id, p.nama]));

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2.6rem] font-bold leading-none">Melaut</h1>
          <p className="mt-1 text-[1.1rem]">
            {sesi.profil.nama_panggilan}
            {kelompok ? `, ${kelompok.nama}` : ''}
          </p>
        </div>
        {ramalan.sekarang && (
          <Link href="/" className="flex items-center gap-2 no-underline">
            <span className="text-redup">Plawangan sekarang</span>
            <LencanaTingkat tingkat={ramalan.sekarang.tingkat} />
          </Link>
        )}
      </header>
      {sesi.profil.role === 'ketua' && (
        <p>
          <Link href="/kelompok" className="tautan font-semibold">
            Buka dashboard kelompok
          </Link>
        </p>
      )}

      {aktif.map((r) => {
        const st = statusTampil(r, sekarang);
        const telat = st === 'terlambat';
        return (
          <section
            key={r.id}
            aria-label="Rencana melaut aktif"
            className={`rounded-3xl p-5 md:p-7 ${telat ? 'bg-t4 text-white' : 'bg-lambung text-white'}`}
          >
            <p className="font-semibold opacity-90">{NAMA_STATUS[st]}</p>
            <h2 className="font-display text-[2.2rem] font-bold leading-tight">
              {r.perahu_id && namaPerahu.get(r.perahu_id) ? `${namaPerahu.get(r.perahu_id)}, ` : ''}
              {r.jumlah_awak} awak
            </h2>
            <p className="mt-1 text-[1.1rem]">
              Berangkat {waktuLengkap(r.jam_berangkat)}, rencana pulang {waktuLengkap(r.perkiraan_pulang)}. {r.zona_tujuan}.
            </p>
            <p className="mt-2">
              {telat
                ? `Sudah lewat ${durasi(sekarang - Date.parse(r.perkiraan_pulang))} dari rencana pulang. Ketua kelompok sudah melihat peringatan ini.`
                : `Ketua kelompok akan diberi tahu kalau lewat ${jamWib(r.perkiraan_pulang)} dan belum konfirmasi pulang.`}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <form action={ubahStatus}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value="pulang" />
                <button type="submit" className="tombol tombol-sinyal tombol-besar">
                  Saya sudah pulang
                </button>
              </form>
              {r.status === 'terjadwal' && Date.parse(r.jam_berangkat) > sekarang && (
                <form action={ubahStatus}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="di_laut" />
                  <button type="submit" className="tombol tombol-garis-putih">
                    Berangkat sekarang
                  </button>
                </form>
              )}
              {r.status !== 'terjadwal' && (
                <form action={perpanjang} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <label htmlFor={`jam-${r.id}`} className="sr-only">
                    Perpanjang berapa jam
                  </label>
                  <select id={`jam-${r.id}`} name="jam" className="min-h-12 rounded-full border-2 border-white bg-transparent px-3 text-white" defaultValue="2">
                    {[1, 2, 3, 4, 6].map((j) => (
                      <option key={j} value={j} className="text-lambung">
                        +{j} jam
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="tombol tombol-garis-putih">
                    Perpanjang
                  </button>
                </form>
              )}
              {r.status === 'terjadwal' && (
                <form action={batalkan}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="tombol tombol-garis-putih">
                    Batal berangkat
                  </button>
                </form>
              )}
            </div>
          </section>
        );
      })}

      {aktif.length === 0 && (
        <section aria-labelledby="judul-catat" className="papan pt-4">
          <h2 id="judul-catat" className="font-display text-[2rem] font-bold">
            Catat rencana melaut
          </h2>
          <p className="mb-4 mt-1 max-w-[42rem]">
            Ketua kelompok bisa melihat siapa yang sedang di laut, dan akan diberi tahu kalau Anda belum konfirmasi pulang. Lokasi Anda tidak
            dilacak.
          </p>
          <FormRencana aksi={catatRencana} perahu={(perahu ?? []).map((p) => ({ id: p.id, nama: p.nama }))} ramalan={ramalan.jam} />
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="judul-perahu" className="papan pt-4">
          <h2 id="judul-perahu" className="font-display text-[2rem] font-bold">
            Perahu saya
          </h2>
          {perahu?.length ? (
            <ul className="mt-2 divide-y divide-garis">
              {perahu.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <strong>
                      {NAMA_KELAS[p.kelas]} &ldquo;{p.nama}&rdquo;
                    </strong>
                    <br />
                    <span className="text-redup">
                      {angka(Number(p.panjang_m), 1)} × {angka(Number(p.lebar_m), 1)} m
                    </span>
                  </span>
                  <form action={hapusPerahu}>
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" className="tautan text-[0.95rem]">
                      Hapus
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2">Belum ada perahu. Tambahkan supaya rincian jam bisa membandingkan tinggi ombak dengan ukuran perahu Anda.</p>
          )}
          <details className="mt-3" open={!perahu?.length}>
            <summary className="cursor-pointer font-semibold">Tambah perahu</summary>
            <div className="mt-3">
              <FormPerahu aksi={simpanPerahu} />
            </div>
          </details>
        </section>

        <section aria-labelledby="judul-riwayat" className="papan pt-4">
          <h2 id="judul-riwayat" className="font-display text-[2rem] font-bold">
            Riwayat
          </h2>
          {riwayat.length ? (
            <ul className="mt-2 divide-y divide-garis">
              {riwayat.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 py-2.5">
                  <span>
                    {hariWib(r.jam_berangkat, { weekday: 'short', day: 'numeric', month: 'short' })}, {jamWib(r.jam_berangkat)}–
                    {r.pulang_at ? jamWib(r.pulang_at) : '?'}
                  </span>
                  <span className="text-redup">{r.dicatat_oleh === sesi.userId ? 'dicatat sendiri' : 'dicatat ketua'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2">Belum ada catatan melaut yang selesai.</p>
          )}
          <p className="mt-3 text-[0.95rem] text-redup">Catatan dihapus otomatis setelah 90 hari.</p>
          {kelompok?.kontak_pos_sar && (
            <p className="mt-4">
              Darurat di laut: <a href={`tel:${kelompok.kontak_pos_sar}`} className="tautan font-bold">{kelompok.nama_pos_sar ?? 'Pos SAR'} ({kelompok.kontak_pos_sar})</a>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
