import type { Metadata } from 'next';
import Link from 'next/link';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { FormRencana } from '@/components/FormRencana';
import { Ikon } from '@/components/Ikon';
import { PenyegarOtomatis } from '@/components/PenyegarOtomatis';
import { LencanaTingkat } from '@/components/Tingkat';
import { FormUndangan } from '@/components/Undangan';
import { wajibPeran } from '@/lib/auth';
import { adaSupabase, env } from '@/lib/env';
import { durasi, jamWib, kunciHari, tampilHp, waktuLengkap, sekarangMs } from '@/lib/format';
import { NAMA_STATUS, statusTampil } from '@/lib/melaut';
import { ramalanRingkas } from '@/lib/ramalan-ringkas';
import { supabaseServer } from '@/lib/supabase/server';
import { cabutUndangan, catatUntukAnggota, tandaiPulang, undangAnggota } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Dashboard kelompok' };

interface Rencana {
  id: string;
  nelayan_id: string;
  perahu_id: string | null;
  status: string;
  jam_berangkat: string;
  perkiraan_pulang: string;
  pulang_at: string | null;
  jumlah_awak: number;
  zona_tujuan: string;
  kontak_darurat: string | null;
  dicatat_oleh: string;
}

export default async function HalamanKelompok() {
  if (!adaSupabase()) return <AkunBelumAktif />;
  const sesi = await wajibPeran('ketua');
  const sb = await supabaseServer();
  const awalHari = new Date(`${kunciHari(new Date().toISOString())}T00:00:00+07:00`).toISOString();
  const [{ data: kelompok }, { data: anggota }, { data: perahu }, { data: aktif }, { data: pulang }, { data: undangan }, ramalan] = await Promise.all([
    sb.from('kelompok').select('id, nama, desa, nama_pos_sar, kontak_pos_sar').eq('id', sesi.profil.kelompok_id!).maybeSingle(),
    sb.from('profiles').select('id, nama_panggilan, no_hp_normalized, role, aktif').eq('kelompok_id', sesi.profil.kelompok_id!).order('nama_panggilan'),
    sb.from('perahu').select('id, nama, pemilik_id, kelas'),
    sb.from('rencana_melaut').select('*').neq('status', 'pulang').order('perkiraan_pulang'),
    sb.from('rencana_melaut').select('*').eq('status', 'pulang').gte('pulang_at', awalHari).order('pulang_at', { ascending: false }),
    sb.from('undangan').select('id, no_hp_target, expires_at, used_at, revoked_at, catatan').is('used_at', null).is('revoked_at', null).gt('expires_at', new Date().toISOString()),
    ramalanRingkas(),
  ]);

  const sekarang = sekarangMs();
  const orang = new Map((anggota ?? []).map((a) => [a.id, a]));
  const kapal = new Map((perahu ?? []).map((p) => [p.id, p]));
  const daftarAktif = ((aktif ?? []) as Rencana[]).map((r) => ({ ...r, st: statusTampil(r, sekarang) }));
  const terlambat = daftarAktif.filter((r) => r.st === 'terlambat');
  const dilaut = daftarAktif.filter((r) => r.st === 'di_laut');
  const sos = kelompok?.kontak_pos_sar;

  const ringkas = (r: Rencana) => {
    const n = orang.get(r.nelayan_id);
    const p = r.perahu_id ? kapal.get(r.perahu_id) : null;
    return `${p ? `Perahu "${p.nama}", ` : ''}${n?.nama_panggilan ?? 'anggota'}, ${r.jumlah_awak} awak`;
  };

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-redup">Ketua kelompok, {sesi.profil.nama_panggilan}</p>
          <h1 className="font-display text-[2.6rem] font-bold leading-none">{kelompok?.nama ?? 'Kelompok'}</h1>
          <p className="mt-1">Desa {kelompok?.desa}</p>
        </div>
        <PenyegarOtomatis terlambat={terlambat.map((r) => ({ id: r.id, teks: `${ringkas(r)}. Rencana pulang ${jamWib(r.perkiraan_pulang)}.` }))} />
      </header>

      {terlambat.map((r) => {
        const n = orang.get(r.nelayan_id);
        const teksSar = `Laporan dari ${kelompok?.nama}: ${ringkas(r)} belum kembali. Berangkat ${waktuLengkap(r.jam_berangkat)}, rencana pulang ${waktuLengkap(r.perkiraan_pulang)}. Zona: ${r.zona_tujuan}.`;
        return (
          <section key={r.id} role="alert" className="rounded-3xl bg-t4 p-5 text-white md:p-7">
            <p className="font-display text-[1.4rem] font-bold">Terlambat pulang</p>
            <h2 className="font-display text-[2.2rem] font-bold leading-tight">{ringkas(r)}</h2>
            <p className="mt-1 text-[1.1rem]">
              Rencana pulang {jamWib(r.perkiraan_pulang)}, sekarang lewat {durasi(sekarang - Date.parse(r.perkiraan_pulang))}. {r.zona_tujuan}.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {n?.no_hp_normalized && (
                <a href={`tel:+${n.no_hp_normalized}`} className="tombol tombol-putih">
                  <Ikon nama="telepon" width={20} height={20} /> Telepon nakhoda
                </a>
              )}
              {r.kontak_darurat && (
                <a href={`https://wa.me/${r.kontak_darurat}`} target="_blank" rel="noopener noreferrer" className="tombol tombol-garis-putih">
                  <Ikon nama="pesan" width={20} height={20} /> WhatsApp keluarga
                </a>
              )}
              {sos && (
                <a href={`tel:${sos}`} className="tombol tombol-sinyal">
                  <Ikon nama="sar" width={20} height={20} /> Hubungi {kelompok?.nama_pos_sar ?? 'Pos SAR'}
                </a>
              )}
              <a href={`https://wa.me/?text=${encodeURIComponent(teksSar)}`} target="_blank" rel="noopener noreferrer" className="tombol tombol-garis-putih">
                Salin laporan untuk SAR
              </a>
              <form action={tandaiPulang}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className="tombol tombol-garis-putih">
                  Tandai sudah pulang
                </button>
              </form>
            </div>
          </section>
        );
      })}

      <dl className="grid gap-px overflow-hidden rounded-2xl bg-garis sm:grid-cols-3">
        <div className="bg-white p-5">
          <dt className="text-redup">Sedang di laut</dt>
          <dd className="font-display text-[2.6rem] font-bold leading-none">{dilaut.length + terlambat.length} perahu</dd>
        </div>
        <div className="bg-white p-5">
          <dt className="text-redup">Terlambat pulang</dt>
          <dd className={`font-display text-[2.6rem] font-bold leading-none ${terlambat.length ? 'text-t4' : ''}`}>{terlambat.length}</dd>
        </div>
        <div className="bg-white p-5">
          <dt className="text-redup">Plawangan sekarang</dt>
          <dd className="mt-1">{ramalan.sekarang ? <Link href="/" className="no-underline"><LencanaTingkat tingkat={ramalan.sekarang.tingkat} /></Link> : '–'}</dd>
        </div>
      </dl>

      <section aria-labelledby="judul-papan" className="papan pt-4">
        <h2 id="judul-papan" className="font-display text-[2rem] font-bold">
          Papan laut hari ini
        </h2>
        {daftarAktif.length + (pulang?.length ?? 0) === 0 ? (
          <p className="mt-2">Belum ada anggota yang mencatat melaut hari ini.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-2xl bg-white">
            <table className="tabel min-w-[46rem]">
              <thead>
                <tr>
                  <th scope="col">Perahu</th>
                  <th scope="col">Nakhoda</th>
                  <th scope="col">Awak</th>
                  <th scope="col">Berangkat</th>
                  <th scope="col">Rencana pulang</th>
                  <th scope="col">Dicatat</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {[...daftarAktif, ...((pulang ?? []) as Rencana[]).map((r) => ({ ...r, st: 'pulang' }))].map((r) => (
                  <tr key={r.id}>
                    <td>{r.perahu_id ? kapal.get(r.perahu_id)?.nama ?? '–' : '–'}</td>
                    <td>
                      {orang.get(r.nelayan_id)?.nama_panggilan ?? '–'}
                      <br />
                      <span className="text-[0.9rem] text-redup">{tampilHp(orang.get(r.nelayan_id)?.no_hp_normalized)}</span>
                    </td>
                    <td>{r.jumlah_awak}</td>
                    <td>{jamWib(r.jam_berangkat)}</td>
                    <td>{jamWib(r.perkiraan_pulang)}</td>
                    <td>{r.dicatat_oleh === r.nelayan_id ? 'sendiri' : 'ketua'}</td>
                    <td>
                      <span className={`font-bold ${r.st === 'terlambat' ? 'text-t4' : ''}`}>
                        {r.st === 'pulang' && r.pulang_at ? `Pulang ${jamWib(r.pulang_at)}` : NAMA_STATUS[r.st]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="judul-catat-anggota" className="papan pt-4">
          <h2 id="judul-catat-anggota" className="font-display text-[2rem] font-bold">
            Catat keberangkatan anggota
          </h2>
          <p className="mb-3 mt-1">Untuk anggota yang tidak memegang HP. Tercatat sebagai &ldquo;dicatat ketua&rdquo;.</p>
          {(anggota ?? []).filter((a) => a.aktif).length ? (
            <FormRencana
              aksi={catatUntukAnggota}
              anggota={(anggota ?? []).filter((a) => a.aktif).map((a) => ({ id: a.id, nama: a.nama_panggilan }))}
              perahu={[]}
              ramalan={ramalan.jam}
              judulTombol="Catat keberangkatan"
            />
          ) : (
            <p>Belum ada anggota. Undang anggota dulu.</p>
          )}
        </section>

        <section aria-labelledby="judul-anggota" className="papan pt-4">
          <h2 id="judul-anggota" className="font-display text-[2rem] font-bold">
            Anggota ({anggota?.length ?? 0})
          </h2>
          <ul className="mt-2 divide-y divide-garis">
            {(anggota ?? []).map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-2.5">
                <span>
                  <strong>{a.nama_panggilan}</strong>
                  {a.role === 'ketua' ? ' (ketua)' : ''}
                  <br />
                  <span className="text-redup">{tampilHp(a.no_hp_normalized)}</span>
                </span>
                <span className="text-redup">
                  {(perahu ?? []).filter((p) => p.pemilik_id === a.id).map((p) => p.nama).join(', ') || 'belum ada perahu'}
                </span>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 font-display text-[1.6rem] font-bold">Undang anggota</h3>
          <div className="mt-2">
            <FormUndangan aksi={undangAnggota} situs={env.siteUrl} />
          </div>
          {undangan?.length ? (
            <>
              <h3 className="mt-6 font-bold">Undangan yang belum dipakai</h3>
              <ul className="mt-1 divide-y divide-garis">
                {undangan.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 py-2">
                    <span>
                      {tampilHp(u.no_hp_target)}
                      {u.catatan ? `, ${u.catatan}` : ''}
                      <br />
                      <span className="text-[0.9rem] text-redup">berlaku sampai {waktuLengkap(u.expires_at)}</span>
                    </span>
                    <form action={cabutUndangan}>
                      <input type="hidden" name="id" value={u.id} />
                      <button type="submit" className="tautan text-[0.95rem]">
                        Cabut
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>

      <p className="text-[0.95rem] text-redup">
        Ketua hanya melihat anggota kelompoknya sendiri. Tidak ada pelacakan lokasi; zona tujuan diisi kasar. Kontak Pos SAR:{' '}
        {sos ? `${kelompok?.nama_pos_sar} ${sos}` : 'belum diisi admin'}.
      </p>
    </div>
  );
}
