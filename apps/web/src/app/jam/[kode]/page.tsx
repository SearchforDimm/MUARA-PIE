import type { Metadata } from 'next';
import Link from 'next/link';
import { arahKeTeks, jelaskanJam, nomorBulan } from '@muara/physics';
import { BannerBmkg } from '@/components/BannerBmkg';
import { Ikon } from '@/components/Ikon';
import { GagalMemuat } from '@/components/Kondisi';
import { KonteksPerahu } from '@/components/KonteksPerahu';
import { LencanaTingkat } from '@/components/Tingkat';
import { ambilKondisiAtauKilasBalik } from '@/lib/data';
import { angka, bertanda, waktuLengkap } from '@/lib/format';
import { kodeJamKeIso, tautanJam } from '@/lib/waktu-url';
import { perahuPenggunaIni } from '@/lib/auth';

export const metadata: Metadata = { title: 'Rincian jam' };

export default async function HalamanJam({ params, searchParams }: PageProps<'/jam/[kode]'>) {
  const { kode } = await params;
  const sp = await searchParams;
  const replay = typeof sp.replay === 'string' ? sp.replay : null;
  const iso = kodeJamKeIso(kode);
  const hasil = await ambilKondisiAtauKilasBalik(replay);
  if (!hasil.ok) return <GagalMemuat pesan={hasil.pesan} catatan={hasil.meta.catatan} />;
  const { ramalan, meta } = hasil;
  const idx = ramalan.jam.findIndex((j) => j.waktu === iso);
  const kembali = replay ? `/?replay=${encodeURIComponent(replay)}` : '/';

  if (idx < 0) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="font-display text-[2.2rem] font-bold">Jam ini di luar 72 jam ramalan</h1>
        <p>Ramalan hanya tersedia untuk 72 jam mulai jam sekarang. Pilih jam lain dari garis waktu.</p>
        <Link href={kembali} className="tombol">
          Kembali ke garis waktu
        </Link>
      </div>
    );
  }

  const j = ramalan.jam[idx];
  const sebelum = ramalan.jam[idx - 1];
  const sesudah = ramalan.jam[idx + 1];
  const p = jelaskanJam(j);
  const perahuSaya = await perahuPenggunaIni();
  const kedalaman = [...new Set(j.skenario.map((s) => s.d))];
  const gammas = [...new Set(j.skenario.map((s) => s.gamma))];
  const daftarArus = [...new Set(j.skenario.map((s) => s.arus))];

  return (
    <div className="space-y-7">
      <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Navigasi jam">
        <Link href={kembali} className="tautan inline-flex items-center gap-1 font-semibold">
          <Ikon nama="kembali" width={20} height={20} /> Garis waktu
        </Link>
        <div className="flex gap-2">
          {sebelum && (
            <Link href={tautanJam(sebelum.waktu, replay)} className="tombol tombol-kedua tombol-kecil">
              <Ikon nama="kembali" width={18} height={18} /> Jam sebelumnya
            </Link>
          )}
          {sesudah && (
            <Link href={tautanJam(sesudah.waktu, replay)} className="tombol tombol-kedua tombol-kecil">
              Jam berikutnya <Ikon nama="lanjut" width={18} height={18} />
            </Link>
          )}
        </div>
      </nav>

      {meta.mode === 'langsung' && <BannerBmkg bmkg={meta.bmkg} />}

      <header className="space-y-3">
        <h1 className="font-display text-[2.6rem] font-bold leading-none md:text-[3.2rem]">{waktuLengkap(j.waktu)}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <LencanaTingkat tingkat={j.tingkat_celah.tingkat} />
          <span className="text-[1.05rem]">
            Lebih ganas dari {Math.round(j.persentil_celah)}% pagi di bulan {nomorBulan(j.bulan)}
          </span>
        </div>
        {meta.mode === 'kilas_balik' && <p className="text-redup">Kilas balik dari arsip ERA5-Ocean dan pasut BIG.</p>}
      </header>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="judul-kenapa" className="papan pt-4">
          <h2 id="judul-kenapa" className="font-display text-[1.9rem] font-bold">
            Kenapa begitu
          </h2>
          <div className="mt-2 max-w-[40rem] space-y-2 text-[1.1rem]">
            {p.kalimat.map((k) => (
              <p key={k}>{k}</p>
            ))}
          </div>
          <p className="mt-3 text-[0.95rem] text-redup">Kalimat di atas disusun dari angka mesin, tanpa dikarang AI.</p>
        </section>

        <section aria-labelledby="judul-input" className="papan pt-4">
          <h2 id="judul-input" className="font-display text-[1.9rem] font-bold">
            Masukan jam ini
          </h2>
          <dl className="mt-2 divide-y divide-garis">
            <Baris label="Tinggi ombak lepas pantai" nilai={`${angka(j.input.hs, 2)} m`} />
            <Baris label="Periode rata-rata" nilai={`${angka(j.input.tm, 2)} s`} />
            <Baris label="Arah datang" nilai={j.input.arah != null ? `${Math.round(j.input.arah)}° (${arahKeTeks(j.input.arah)})` : '–'} />
            {j.input.swell_h != null && (
              <Baris label="Swell utama" nilai={`${angka(j.input.swell_h, 2)} m, ${angka(j.input.swell_t ?? NaN, 1)} s`} />
            )}
            <Baris label="Muka laut (MSL BIG)" nilai={`${bertanda(j.input.muka_laut)} m, ${j.fase_pasut}`} />
            <Baris label="Sudut datang thd arah hadap muara" nilai={`${bertanda(j.theta0, 0)}°`} />
            <Baris label="Koefisien shoaling, refraksi (median)" nilai={`Ks ${angka(j.Ks_median, 2)}, Kr ${angka(j.Kr_median, 2)}`} />
            <Baris label="Laut lepas dibanding semua jam bulan ini" nilai={`P${Math.round(j.persentil_laut)}, ${j.tingkat_laut.label.toLowerCase()}`} />
          </dl>
        </section>
      </div>

      <section aria-labelledby="judul-skenario" className="papan pt-4">
        <h2 id="judul-skenario" className="font-display text-[1.9rem] font-bold">
          Hasil {j.jumlah_skenario} skenario: {j.jumlah_pecah} pecah
        </h2>
        <p className="mt-1 max-w-[44rem]">
          Baris adalah kedalaman celah terhadap MSL BIG, kolom adalah indeks pecah γ. Angka di kotak adalah rasio tinggi ombak terhadap batas pecah
          γ·h. Rasio 1 atau lebih berarti ombak pecah di celah (kotak gelap).
        </p>
        {daftarArus.map((arus) => (
          <div key={arus} className="mt-4 overflow-x-auto">
            {daftarArus.length > 1 && <h3 className="mb-2 font-bold">Arus sungai {angka(arus, 1)} m/s</h3>}
            <table className="border-separate border-spacing-1 text-center">
              <caption className="sr-only">Rasio ombak per skenario</caption>
              <thead>
                <tr>
                  <th scope="col" className="px-2 text-left text-[0.9rem] font-semibold text-redup">
                    Kedalaman \ γ
                  </th>
                  {gammas.map((g) => (
                    <th key={g} scope="col" className="w-20 text-[1rem]">
                      {angka(g, 2)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {kedalaman.map((d) => (
                  <tr key={d}>
                    <th scope="row" className="px-2 text-left font-semibold">
                      {angka(d, 1)} m
                    </th>
                    {gammas.map((g) => {
                      const s = j.skenario.find((x) => x.d === d && x.gamma === g && x.arus === arus)!;
                      return (
                        <td
                          key={g}
                          className={`h-14 w-20 rounded-lg text-[1.05rem] font-bold ${s.pecah ? 'bg-lambung text-white' : 'border-2 border-garis bg-white'}`}
                        >
                          {angka(s.rasio, 2)}
                          <span className="sr-only">{s.pecah ? ', pecah' : ', tidak pecah'}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        <p className="mt-3 text-[1.1rem]">
          Tinggi ombak di celah: <strong>{angka(j.H_celah_min)}–{angka(j.H_celah_maks)} m</strong> (nilai tengah {angka(j.H_celah_median)} m).
          {j.jarak_pecah?.median != null && ` Pada nilai tengah skenario, ombak mulai pecah sekitar ${Math.round(j.jarak_pecah.median / 10) * 10} m dari mulut muara.`}
        </p>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="judul-perahu" className="papan pt-4">
          <h2 id="judul-perahu" className="font-display text-[1.9rem] font-bold">
            Konteks perahu
          </h2>
          <div className="mt-2">
            <KonteksPerahu Hmin={j.H_celah_min} Hmaks={j.H_celah_maks} Hmedian={j.H_celah_median} perahuSaya={perahuSaya} />
          </div>
        </section>
        <section aria-labelledby="judul-batas" className="papan pt-4">
          <h2 id="judul-batas" className="font-display text-[1.9rem] font-bold">
            Batasan
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>Kedalaman celah belum pernah diukur langsung, jadi dihitung sebagai rentang.</li>
            <li>Rasio di celah adalah indikator seberapa jauh ombak melewati batas pecah, bukan tinggi ombak setelah pecah.</li>
            <li>Model gelombang global bisa meleset di dekat pantai. Peringatan BMKG selalu didahulukan.</li>
          </ul>
          <p className="mt-3">
            <Link href="/bukti#asumsi" className="tautan font-semibold">
              Semua asumsi dan hasil uji
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}

function Baris({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-redup">{label}</dt>
      <dd className="text-right font-bold">{nilai}</dd>
    </div>
  );
}
