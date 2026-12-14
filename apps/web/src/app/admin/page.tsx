import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { normalisasiSkenario, type ParameterSkenario } from '@muara/physics';
import { TAUTAN_BMKG } from '@/components/BannerBmkg';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { FormSederhana } from '@/components/FormSederhana';
import { PratinjauSkenario } from '@/components/PratinjauSkenario';
import { FormUndangan } from '@/components/Undangan';
import { ambilSesi } from '@/lib/auth';
import { backtest } from '@/lib/data';
import { adaSupabase, env } from '@/lib/env';
import { isoKeWibLokal, sekarangMs, tampilHp, waktuLengkap } from '@/lib/format';
import { supabaseServer } from '@/lib/supabase/server';
import { buatKelompok, buatSkenario, cabutPeringatan, tambahPeringatan, undangPengurus } from './actions';
import { keluar } from '../akun/actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Panel admin' };

const NAMA_AKSI: Record<string, string> = {
  'skenario.buat': 'membuat versi skenario',
  'skenario.seed': 'skenario awal (seed)',
  'maintenance.jalan': 'pemeliharaan otomatis',
  'peringatan_bmkg.insert': 'menambah peringatan BMKG',
  'peringatan_bmkg.update': 'mengubah peringatan BMKG',
  'kelompok.insert': 'membuat kelompok',
  'profiles.insert': 'akun baru dibuat',
  'undangan.insert': 'membuat undangan',
  'undangan.update': 'undangan dipakai/dicabut',
  'rencana_melaut.update': 'status melaut berubah',
};

export default async function HalamanAdmin() {
  if (!adaSupabase()) return <AkunBelumAktif />;
  const sesi = await ambilSesi();
  if (sesi?.peran !== 'admin') redirect('/admin/masuk');
  if (sesi.aal !== 'aal2') redirect('/admin/2fa');

  const sb = await supabaseServer();
  const sekarang = new Date().toISOString();
  const [runs, ramalan, pasut, peringatan, skenario, kelompok, audit, undangan] = await Promise.all([
    sb.from('pipeline_runs').select('*').order('mulai_at', { ascending: false }).limit(8),
    sb.from('ramalan_gelombang').select('waktu_utc, diambil_at, model').gte('waktu_utc', sekarang).order('waktu_utc', { ascending: false }),
    sb.from('pasut_big').select('waktu_utc').order('waktu_utc', { ascending: false }).limit(1),
    sb.from('peringatan_bmkg').select('*').is('dicabut_at', null).gt('berlaku_sampai', sekarang).order('berlaku_mulai'),
    sb.from('skenario_versi').select('versi, parameter, alasan, aktif, created_at').order('versi', { ascending: false }),
    sb.from('kelompok').select('id, nama, desa, nama_pos_sar, kontak_pos_sar').order('nama'),
    sb.from('audit_log').select('id, waktu, aktor_peran, aksi, rekaman_id, alasan').order('waktu', { ascending: false }).limit(25),
    sb.from('undangan').select('id, target_role, no_hp_target, expires_at, used_at, revoked_at').in('target_role', ['ketua', 'sar']).order('created_at', { ascending: false }).limit(10),
  ]);
  const aktif = (skenario.data ?? []).find((s) => s.aktif);
  const paramAktif = normalisasiSkenario(aktif?.parameter as ParameterSkenario);
  const jamTersimpan = ramalan.data?.length ?? 0;
  const terakhirAmbil = (ramalan.data ?? []).reduce<string | null>((a, r) => (!a || r.diambil_at > a ? r.diambil_at : a), null);
  const runTerakhir = runs.data?.[0];
  const pasutSampai = pasut.data?.[0]?.waktu_utc;

  const sehat = (ok: boolean, teks: string) => (
    <span className={`inline-flex items-center gap-1.5 font-bold ${ok ? '' : 'text-t4'}`}>
      <span aria-hidden="true">{ok ? '●' : '▲'}</span>
      {teks}
    </span>
  );

  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-redup">Admin, 2FA aktif, {sesi.email}</p>
          <h1 className="font-display text-[2.6rem] font-bold leading-none">Panel admin</h1>
        </div>
        <form action={keluar}>
          <button className="tombol tombol-kedua" type="submit">
            Keluar
          </button>
        </form>
      </header>
      <nav aria-label="Bagian panel" className="flex flex-wrap gap-2">
        {[
          ['#kesehatan', 'Kesehatan data'],
          ['#bmkg', 'Peringatan BMKG'],
          ['#skenario', 'Skenario'],
          ['#akun', 'Kelompok dan akun'],
          ['#audit', 'Audit log'],
        ].map(([h, l]) => (
          <a key={h} href={h} className="rounded-full border-2 border-lambung px-4 py-1.5 font-semibold no-underline hover:bg-white">
            {l}
          </a>
        ))}
      </nav>
      <p className="rounded-xl bg-white p-4">
        Admin tidak bisa mengubah angka keluaran mesin atau catatan melaut nelayan. Semua perubahan skenario, peringatan, kelompok, dan akun
        tercatat di audit log yang tidak bisa dihapus.
      </p>

      <section id="kesehatan" aria-labelledby="judul-kesehatan" className="papan pt-4">
        <h2 id="judul-kesehatan" className="font-display text-[2rem] font-bold">
          Kesehatan data
        </h2>
        <div className="mt-3 overflow-x-auto rounded-2xl bg-white">
          <table className="tabel min-w-[40rem]">
            <thead>
              <tr>
                <th scope="col">Sumber</th>
                <th scope="col">Keadaan</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Ramalan gelombang tersimpan</td>
                <td>
                  {jamTersimpan} jam ke depan{terakhirAmbil ? `, diambil ${waktuLengkap(terakhirAmbil)}` : ''}
                  {ramalan.data?.[0]?.model ? `, model ${ramalan.data[0].model}` : ''}
                </td>
                <td>{sehat(jamTersimpan >= 48 && !!terakhirAmbil && sekarangMs() - Date.parse(terakhirAmbil) < 3 * 3600_000, jamTersimpan >= 48 ? 'Normal' : 'Halaman publik mengambil langsung dari Open-Meteo')}</td>
              </tr>
              <tr>
                <td>Pipeline per jam (GitHub Actions)</td>
                <td>{runTerakhir ? `${waktuLengkap(runTerakhir.mulai_at)}, ${runTerakhir.status ?? 'berjalan'}, ${runTerakhir.baris_upsert ?? 0} baris${runTerakhir.pesan_error ? `, ${runTerakhir.pesan_error}` : ''}` : 'Belum pernah jalan'}</td>
                <td>{sehat(runTerakhir?.status === 'success', runTerakhir?.status === 'fallback_ecmwf' ? 'Cadangan ECMWF' : runTerakhir?.status === 'success' ? 'Normal' : 'Perlu dicek')}</td>
              </tr>
              <tr>
                <td>Prediksi pasut BIG</td>
                <td>{pasutSampai ? `tersedia sampai ${waktuLengkap(pasutSampai)}` : 'Tabel pasut_big kosong (memakai file cadangan sampai 28 Jan 2027)'}</td>
                <td>{sehat(!!pasutSampai, pasutSampai ? 'Normal' : 'Jalankan npm run seed:pasut')}</td>
              </tr>
              <tr>
                <td>Peringatan BMKG</td>
                <td>Diisi manual sampai izin integrasi tertulis keluar ({env.bmkgAutoSync ? 'otomatis aktif' : 'otomatis nonaktif'})</td>
                <td>{sehat(true, `${peringatan.data?.length ?? 0} aktif`)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="bmkg" aria-labelledby="judul-bmkg" className="papan grid gap-8 pt-4 lg:grid-cols-2">
        <div>
          <h2 id="judul-bmkg" className="font-display text-[2rem] font-bold">
            Peringatan BMKG
          </h2>
          <p className="mt-1">
            Salin dari{' '}
            <a href={TAUTAN_BMKG} className="tautan" target="_blank" rel="noopener noreferrer">
              halaman resmi BMKG Maritim
            </a>
            . Kategori tinggi ke atas membuat semua jam &ldquo;Paling berbahaya&rdquo;. Kategori sedang hanya memunculkan banner.
          </p>
          {peringatan.data?.length ? (
            <ul className="mt-3 divide-y divide-garis rounded-2xl bg-white px-4">
              {peringatan.data.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 py-3">
                  <span>
                    <strong>
                      {p.wilayah === 'perairan_jember' ? 'Perairan Jember' : 'Samudra Hindia selatan Jatim'}: {p.kategori.replace('_', ' ')}
                    </strong>
                    <br />
                    <span className="text-[0.92rem] text-redup">
                      {waktuLengkap(p.berlaku_mulai)} sampai {waktuLengkap(p.berlaku_sampai)}
                    </span>
                  </span>
                  <form action={cabutPeringatan}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="tautan" type="submit">
                      Cabut
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3">Tidak ada peringatan aktif.</p>
          )}
        </div>
        <div>
          <h3 className="font-display text-[1.6rem] font-bold">Tambah peringatan</h3>
          <FormSederhana aksi={tambahPeringatan} tombol="Simpan peringatan">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="wilayah" className="label-isian">
                  Wilayah
                </label>
                <select id="wilayah" name="wilayah" className="isian">
                  <option value="perairan_jember">Perairan Jember</option>
                  <option value="samudra_hindia_selatan_jatim">Samudra Hindia selatan Jatim</option>
                </select>
              </div>
              <div>
                <label htmlFor="kategori" className="label-isian">
                  Kategori
                </label>
                <select id="kategori" name="kategori" className="isian" defaultValue="tinggi">
                  <option value="sedang">Sedang (1,25–2,5 m)</option>
                  <option value="tinggi">Tinggi (2,5–4 m)</option>
                  <option value="sangat_tinggi">Sangat tinggi (4–6 m)</option>
                  <option value="ekstrem">Ekstrem (6–9 m)</option>
                  <option value="sangat_ekstrem">Sangat ekstrem (&gt; 9 m)</option>
                </select>
              </div>
              <div>
                <label htmlFor="berlaku_mulai" className="label-isian">
                  Berlaku mulai (WIB)
                </label>
                <input id="berlaku_mulai" name="berlaku_mulai" type="datetime-local" className="isian" defaultValue={isoKeWibLokal(new Date().toISOString())} required />
              </div>
              <div>
                <label htmlFor="berlaku_sampai" className="label-isian">
                  Sampai (WIB)
                </label>
                <input id="berlaku_sampai" name="berlaku_sampai" type="datetime-local" className="isian" defaultValue={isoKeWibLokal(new Date(sekarangMs() + 72 * 3600_000).toISOString())} required />
              </div>
            </div>
            <div>
              <label htmlFor="tautan_sumber" className="label-isian">
                Tautan ke halaman BMKG
              </label>
              <input id="tautan_sumber" name="tautan_sumber" type="url" className="isian" defaultValue={TAUTAN_BMKG} required />
            </div>
            <div>
              <label htmlFor="keterangan" className="label-isian">
                Keterangan (opsional)
              </label>
              <input id="keterangan" name="keterangan" className="isian" maxLength={280} />
            </div>
          </FormSederhana>
        </div>
      </section>

      <section id="skenario" aria-labelledby="judul-skenario" className="papan pt-4">
        <h2 id="judul-skenario" className="font-display text-[2rem] font-bold">
          Konfigurasi skenario
        </h2>
        <p className="mt-1">
          Versi aktif v{aktif?.versi ?? '–'}, dibuat {aktif ? waktuLengkap(aktif.created_at) : '–'}. {aktif?.alasan}
        </p>
        <div className="mt-4">
          <PratinjauSkenario aktif={paramAktif} kasus={backtest.kasus.map((k) => ({ id: k.id, kejadian: k.kejadian, input: k.input }))} aksi={buatSkenario} />
        </div>
        {(skenario.data?.length ?? 0) > 1 && (
          <details className="mt-4">
            <summary className="cursor-pointer font-semibold">Riwayat versi</summary>
            <ul className="mt-2 space-y-2">
              {skenario.data!.map((s) => (
                <li key={s.versi}>
                  <strong>v{s.versi}</strong> {s.aktif ? '(aktif)' : ''}, {waktuLengkap(s.created_at)}: {s.alasan}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section id="akun" aria-labelledby="judul-akun" className="papan grid gap-8 pt-4 lg:grid-cols-2">
        <div>
          <h2 id="judul-akun" className="font-display text-[2rem] font-bold">
            Kelompok
          </h2>
          <ul className="mt-2 divide-y divide-garis">
            {(kelompok.data ?? []).map((k) => (
              <li key={k.id} className="py-2.5">
                <strong>{k.nama}</strong>, desa {k.desa}
                <br />
                <span className="text-[0.92rem] text-redup">Pos SAR: {k.nama_pos_sar ? `${k.nama_pos_sar} ${k.kontak_pos_sar}` : 'belum diisi'}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-5 font-display text-[1.6rem] font-bold">Tambah kelompok</h3>
          <FormSederhana aksi={buatKelompok} tombol="Buat kelompok">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="nama-kel" className="label-isian">
                  Nama KUB
                </label>
                <input id="nama-kel" name="nama" className="isian" required />
              </div>
              <div>
                <label htmlFor="desa" className="label-isian">
                  Desa
                </label>
                <input id="desa" name="desa" className="isian" required />
              </div>
              <div>
                <label htmlFor="nama_pos_sar" className="label-isian">
                  Nama Pos SAR
                </label>
                <input id="nama_pos_sar" name="nama_pos_sar" className="isian" placeholder="Pos SAR Jember" />
              </div>
              <div>
                <label htmlFor="kontak_pos_sar" className="label-isian">
                  Nomor Pos SAR
                </label>
                <input id="kontak_pos_sar" name="kontak_pos_sar" className="isian" inputMode="tel" />
              </div>
            </div>
          </FormSederhana>
        </div>
        <div>
          <h2 className="font-display text-[2rem] font-bold">Undang ketua atau mitra SAR</h2>
          <p className="mb-3 mt-1">Nelayan diundang oleh ketua kelompoknya, bukan oleh admin.</p>
          <FormUndangan
            aksi={undangPengurus}
            situs={env.siteUrl}
            peran={[
              { nilai: 'ketua', label: 'Ketua kelompok' },
              { nilai: 'sar', label: 'Mitra SAR (lihat saja)' },
            ]}
            kelompok={(kelompok.data ?? []).map((k) => ({ id: k.id, nama: k.nama }))}
          />
          {undangan.data?.length ? (
            <ul className="mt-4 divide-y divide-garis text-[0.95rem]">
              {undangan.data.map((u) => (
                <li key={u.id} className="py-2">
                  {u.target_role} untuk {tampilHp(u.no_hp_target)}: {u.used_at ? 'sudah dipakai' : u.revoked_at ? 'dicabut' : `berlaku sampai ${waktuLengkap(u.expires_at)}`}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <section id="audit" aria-labelledby="judul-audit" className="papan pt-4">
        <h2 id="judul-audit" className="font-display text-[2rem] font-bold">
          Audit log terbaru
        </h2>
        <p className="mt-1 text-redup">Tidak berisi data pribadi. Tidak bisa diubah atau dihapus siapa pun.</p>
        <ul className="mt-3 divide-y divide-garis rounded-2xl bg-white px-4">
          {(audit.data ?? []).map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2.5">
              <span>
                <strong>{a.aktor_peran ?? 'sistem'}</strong> {NAMA_AKSI[a.aksi] ?? a.aksi}
                {a.alasan ? `: ${a.alasan}` : ''}
              </span>
              <span className="text-redup">{waktuLengkap(a.waktu)}</span>
            </li>
          ))}
        </ul>
      </section>
      <p>
        <Link href="/bukti" className="tautan">
          Halaman bukti publik
        </Link>
      </p>
    </div>
  );
}
