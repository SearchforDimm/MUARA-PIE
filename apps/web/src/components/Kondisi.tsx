import Link from 'next/link';
import type { Kasus, MetaKondisi } from '@/lib/data';
import { tanggalPanjang, waktuLengkap } from '@/lib/format';
import { Ikon } from './Ikon';

const NAMA_MODEL: Record<string, string> = {
  meteofrance_wave: 'MeteoFrance Wave (MFWAM)',
  ecmwf_wam: 'ECMWF WAM',
  era5_ocean: 'ERA5-Ocean (arsip)',
};

export function SumberData({ meta }: { meta: MetaKondisi }) {
  return (
    <section aria-labelledby="judul-sumber" className="papan pt-4 text-[0.95rem]">
      <h2 id="judul-sumber" className="font-display text-[1.5rem] font-bold leading-tight">
        Sumber angka ini
      </h2>
      <ul className="mt-2 space-y-1.5 text-redup">
        <li>
          Gelombang: Open-Meteo Marine, model {NAMA_MODEL[meta.model] ?? meta.model}, titik lepas pantai {meta.model === 'era5_ocean' ? '−8,5 / 113,5' : '−8,54 / 113,45'}
          {meta.sumber_gelombang === 'cache_database' ? ' (tersimpan per jam)' : ''}
          {meta.diambil_at ? `, diambil ${waktuLengkap(meta.diambil_at)}` : ''}.
        </li>
        <li>Muka laut: {meta.sumber_pasut}.</li>
        <li>
          Skenario {meta.skenario_versi ? `versi ${meta.skenario_versi}` : 'bawaan (v1)'}: kedalaman celah{' '}
          {meta.skenario.kedalaman_celah_m.map((x) => x.toLocaleString('id-ID')).join(', ')} m × indeks pecah γ{' '}
          {meta.skenario.gamma.map((x) => x.toLocaleString('id-ID')).join(', ')}
          {meta.skenario.arus_sungai_ms && meta.skenario.arus_sungai_ms.some((a) => a > 0)
            ? ` × arus sungai ${meta.skenario.arus_sungai_ms.map((x) => x.toLocaleString('id-ID')).join(', ')} m/s`
            : ''}
          .
        </li>
        {meta.catatan.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <p className="mt-2 text-redup">Data gelombang: Open-Meteo.com (CC BY 4.0). Prediksi pasang surut: BIG (SRGI). Batimetri: BATNAS, BIG.</p>
    </section>
  );
}

export function BannerKilasBalik({ kasus }: { kasus: Kasus }) {
  return (
    <section aria-label="Mode kilas balik" className="rounded-2xl border-2 border-lambung bg-white p-4 md:p-5">
      <p className="font-display text-[1.5rem] font-bold leading-tight">Kilas balik: {tanggalPanjang(kasus.waktu_utc)}</p>
      <p className="mt-1">
        {kasus.kejadian}. {kasus.jenis_waktu === 'jam pasti' ? `Kejadian sekitar pukul ${kasus.jam_kejadian} WIB.` : `Jam kejadian tidak diketahui pasti, dihitung pada pukul ${kasus.jam_dihitung_wib} WIB (${kasus.jenis_waktu}).`}{' '}
        Ini kondisi yang dihitung ulang mesin MUARA dari arsip ERA5-Ocean dan pasut BIG, bukan ramalan yang tersedia hari itu.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        <Link href="/" className="tautan font-semibold">
          Kembali ke kondisi sekarang
        </Link>
        <Link href={`/bukti#kasus-${kasus.id}`} className="tautan">
          Lihat kasus ini di halaman Bukti
        </Link>
      </p>
    </section>
  );
}

export function GagalMemuat({ pesan, catatan }: { pesan: string; catatan?: string[] }) {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border-2 border-garis bg-white p-6">
      <div className="flex items-start gap-3">
        <Ikon nama="peringatan" width={28} height={28} className="shrink-0" />
        <div>
          <h1 className="font-display text-[1.8rem] font-bold leading-tight">Ramalan belum tersedia</h1>
          <p className="mt-2">{pesan}</p>
          <p className="mt-2">Selama itu, pantau halaman resmi BMKG Maritim dan tanyakan kondisi plawangan ke ketua kelompok.</p>
          {catatan?.length ? <p className="mt-3 text-[0.9rem] text-redup">Rincian teknis: {catatan.join('; ')}</p> : null}
          <p className="mt-4 flex flex-wrap gap-3">
            <a href="https://maritim.bmkg.go.id/" className="tombol" rel="noopener noreferrer" target="_blank">
              Buka BMKG Maritim
            </a>
            <Link href="/bukti" className="tombol tombol-kedua">
              Lihat halaman Bukti
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
