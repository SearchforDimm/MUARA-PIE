import type { Metadata } from 'next';
import { PetaMuara, type JamPeta } from '@/components/PetaMuara';
import { GagalMemuat } from '@/components/Kondisi';
import { ambilKondisiAtauKilasBalik, transek } from '@/lib/data';
import { jamWib, labelHariRelatif } from '@/lib/format';
import { TITIK_MODEL, TITIK_MUARA } from '@/lib/marine';

export const metadata: Metadata = { title: 'Peta muara' };

export default async function HalamanPeta({ searchParams }: PageProps<'/peta'>) {
  const sp = await searchParams;
  const replay = typeof sp.replay === 'string' ? sp.replay : null;
  const hasil = await ambilKondisiAtauKilasBalik(replay);
  if (!hasil.ok) return <GagalMemuat pesan={hasil.pesan} catatan={hasil.meta.catatan} />;
  const acuan = hasil.ramalan.jam[0].waktu;
  const jam: JamPeta[] = hasil.ramalan.jam.map((j) => ({
    waktu: j.waktu,
    label: `${replay ? '' : labelHariRelatif(j.waktu, acuan) + ' '}${jamWib(j.waktu)} WIB`.trim(),
    tingkat: j.tingkat_celah.tingkat,
    labelTingkat: j.tingkat_celah.label,
    hs: j.input.hs,
    arah: j.input.arah,
    eta: j.input.muka_laut,
    median: j.jarak_pecah?.median ?? null,
    terdekat: j.jarak_pecah?.terdekat ?? null,
    terjauh: j.jarak_pecah?.terjauh ?? null,
  }));
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-[2.6rem] font-bold leading-none">Peta muara</h1>
        <p className="mt-2 max-w-[44rem]">
          Geser jam untuk melihat di mana ombak mulai pecah sebelum mencapai mulut muara. Pita berwarna adalah nilai tengah semua
          skenario. Pita abu-abu adalah skenario terjauh, tanda ketidakpastian.
        </p>
      </header>
      <PetaMuara jam={jam} transek={transek} muara={TITIK_MUARA} model={TITIK_MODEL} arahHadap={hasil.meta.skenario.arah_hadap_muara_deg ?? 230} />
      <section className="papan max-w-[46rem] pt-4">
        <h2 className="font-display text-[1.7rem] font-bold">Yang tergambar di peta</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>Garis putus-putus: transek perhitungan sepanjang 17,1 km dari titik model gelombang (−8,54 / 113,45) ke mulut muara.</li>
          <li>Kedalaman sepanjang transek dari BATNAS v1.6 (BIG). 1 km terakhir diganti skenario kedalaman celah, karena BATNAS terlalu kasar di dekat jetty.</li>
          <li>Garis kedalaman dianggap sejajar pantai, jadi zona pecah digambar sebagai pita sejajar pantai. Ini penyederhanaan, bukan peta survei.</li>
        </ul>
        <p className="mt-2 text-[0.92rem] text-redup">Peta dasar: OpenFreeMap, data © kontributor OpenStreetMap.</p>
      </section>
    </div>
  );
}
