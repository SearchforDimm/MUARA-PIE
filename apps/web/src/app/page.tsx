import Link from 'next/link';
import { jelaskanJam, nomorBulan } from '@muara/physics';
import { BannerBmkg } from '@/components/BannerBmkg';
import { GarisWaktu } from '@/components/GarisWaktu';
import { Ikon } from '@/components/Ikon';
import { BannerKilasBalik, GagalMemuat, SumberData } from '@/components/Kondisi';
import { SkalaTingkat, TandaTingkat } from '@/components/Tingkat';
import { ambilKondisiAtauKilasBalik } from '@/lib/data';
import { angka, bertanda, hariWib, jamWib, labelHariRelatif, waktuLengkap } from '@/lib/format';
import { arahKeTeks } from '@muara/physics';
import { tautanJam } from '@/lib/waktu-url';

export default async function HalamanKondisi({ searchParams }: PageProps<'/'>) {
  const sp = await searchParams;
  const replay = typeof sp.replay === 'string' ? sp.replay : null;
  const hasil = await ambilKondisiAtauKilasBalik(replay);
  if (!hasil.ok) return <GagalMemuat pesan={hasil.pesan} catatan={hasil.meta.catatan} />;

  const { ramalan, meta } = hasil;
  const kasus = meta.kasus;
  // Sekarang = jam pertama, atau jam kejadian bila kilas balik
  const kini =
    (kasus && ramalan.jam.find((j) => j.waktu === kasus.waktu_utc)) ?? ramalan.jam[0];
  const t = kini.tingkat_celah.tingkat;
  const penjelasan = jelaskanJam(kini);
  const rKey = kasus ? kasus.id : null;

  return (
    <div className="space-y-8">
      {kasus && <BannerKilasBalik kasus={kasus} />}
      <BannerBmkg bmkg={meta.bmkg} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-8">
          {/* Status sekarang: papan berwarna tingkat */}
          <section aria-labelledby="judul-status" data-tingkat={t} className="bg-tk overflow-hidden rounded-3xl">
            <div className="px-5 pb-5 pt-4 md:px-7 md:pt-6">
              <p className="text-[1rem] font-semibold opacity-90">
                {kasus ? 'Saat kejadian' : 'Sekarang'}, {waktuLengkap(kini.waktu)}
              </p>
              <h1 id="judul-status" className="font-display mt-1 flex items-center gap-3 text-[3.4rem] font-bold leading-[0.95] md:text-[4.6rem]">
                <span className="scale-[1.9] md:scale-[2.3]" aria-hidden="true">
                  <TandaTingkat tingkat={t} />
                </span>
                <span className="ml-4">{kini.tingkat_celah.label}</span>
              </h1>
              <p className="mt-3 max-w-[38rem] text-[1.2rem] font-semibold leading-snug">{penjelasan.ringkas}</p>
            </div>
            <dl className="grid grid-cols-2 gap-px bg-black/10 text-lambung md:grid-cols-4">
              <Fakta label="Ombak lepas pantai" nilai={`${angka(kini.input.hs)} m, ${angka(kini.input.tm)} s`} />
              <Fakta label="Datang dari" nilai={kini.input.arah != null ? `${arahKeTeks(kini.input.arah)}, ${Math.round(kini.input.arah)}°` : '–'} />
              <Fakta label="Muka laut (MSL BIG)" nilai={`${bertanda(kini.input.muka_laut)} m, ${kini.fase_pasut}`} />
              <Fakta label="Skenario ombak pecah" nilai={`${kini.jumlah_pecah} dari ${kini.jumlah_skenario}`} />
            </dl>
            <div className="bg-white px-5 py-3 md:px-7">
              <Link href={tautanJam(kini.waktu, rKey)} className="tautan inline-flex items-center gap-1 font-bold">
                Rincian jam ini: kenapa {kini.tingkat_celah.label.toLowerCase()}
                <Ikon nama="lanjut" width={20} height={20} />
              </Link>
            </div>
          </section>

          {/* Garis waktu 72 jam */}
          <section aria-labelledby="judul-garis" className="rounded-3xl bg-lambung p-4 text-white md:p-6">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <h2 id="judul-garis" className="font-display text-[2rem] font-bold leading-none">
                {ramalan.jam.length} jam ke depan
              </h2>
              <p className="text-[0.95rem] text-white/80">Ketuk satu jam untuk melihat rinciannya.</p>
            </div>
            <GarisWaktu jam={ramalan.jam} acuan={ramalan.jam[0].waktu} replay={rKey} sorot={kini.waktu} />
            <div className="mt-5 rounded-xl bg-white p-3 text-lambung">
              <SkalaTingkat />
            </div>
            <details className="mt-4">
              <summary className="cursor-pointer font-semibold text-white">Lihat sebagai daftar jam</summary>
              <div className="mt-3 max-h-[28rem] overflow-auto rounded-xl bg-white text-lambung">
                <table className="tabel">
                  <thead className="sticky top-0 bg-white">
                    <tr>
                      <th scope="col">Jam (WIB)</th>
                      <th scope="col">Plawangan</th>
                      <th scope="col">Ombak lepas</th>
                      <th scope="col">Muka laut</th>
                      <th scope="col">Pecah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ramalan.jam.map((j) => (
                      <tr key={j.waktu}>
                        <td>
                          <Link className="tautan" href={tautanJam(j.waktu, rKey)}>
                            {kasus ? hariWib(j.waktu, { weekday: 'short' }) : labelHariRelatif(j.waktu, ramalan.jam[0].waktu)} {jamWib(j.waktu)}
                          </Link>
                        </td>
                        <td>{j.tingkat_celah.label}</td>
                        <td>{angka(j.input.hs)} m</td>
                        <td>{bertanda(j.input.muka_laut)} m</td>
                        <td>
                          {j.jumlah_pecah}/{j.jumlah_skenario}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        </div>

        <aside className="space-y-8">
          <section aria-labelledby="judul-tenang" className="papan pt-4">
            <h2 id="judul-tenang" className="font-display text-[1.75rem] font-bold leading-tight">
              Jam yang relatif lebih tenang
            </h2>
            {ramalan.jendela_tenang.length ? (
              <ul className="mt-3 divide-y divide-garis">
                {ramalan.jendela_tenang.map((w) => (
                  <li key={w.mulai} className="py-3">
                    <Link href={tautanJam(w.mulai, rKey)} className="group block no-underline">
                      <span className="block text-[1.15rem] font-bold group-hover:underline">
                        {kasus ? hariWib(w.mulai, { weekday: 'long' }) : labelHariRelatif(w.mulai, ramalan.jam[0].waktu)} {jamWib(w.mulai)}–{jamWib(w.selesai)}
                      </span>
                      <span className="text-redup">
                        Air {w.fase}, {w.tingkat_maks === 1 ? 'lebih tenang' : 'sedang'} sepanjang {w.jam} jam
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3">
                {ramalan.bmkg_override
                  ? 'Selama peringatan BMKG berlaku, MUARA tidak menyarankan jam mana pun.'
                  : 'Dalam 72 jam ke depan tidak ada blok dua jam atau lebih yang tergolong lebih tenang atau sedang.'}
              </p>
            )}
            <p className="mt-3 text-[0.95rem] text-redup">
              Lebih tenang dibanding pagi-pagi biasa di bulan {nomorBulan(kini.bulan)}, bukan berarti aman. Keputusan tetap di tangan nakhoda.
            </p>
          </section>

          <section aria-labelledby="judul-kenapa" className="papan pt-4">
            <h2 id="judul-kenapa" className="font-display text-[1.75rem] font-bold leading-tight">
              Cara membacanya
            </h2>
            <p className="mt-2">
              Warna plawangan dihitung dari ramalan gelombang lepas pantai yang dibawa ke mulut muara dengan fisika gelombang, lalu
              dibandingkan dengan pagi-pagi pukul 04.00–07.00 di bulan yang sama sejak 2016. Kedalaman celah tidak diketahui pasti,
              jadi mesin menghitung {meta.skenario.kedalaman_celah_m.length * meta.skenario.gamma.length * (meta.skenario.arus_sungai_ms?.length ?? 1)}{' '}
              skenario sekaligus.
            </p>
            <p className="mt-2">
              <Link href="/bukti" className="tautan font-semibold">
                Lihat apa yang sudah diuji
              </Link>
            </p>
          </section>

          <SumberData meta={meta} />
        </aside>
      </div>
    </div>
  );
}

function Fakta({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="bg-white/90 px-5 py-3 md:px-7">
      <dt className="text-[0.88rem] text-redup">{label}</dt>
      <dd className="text-[1.1rem] font-bold">{nilai}</dd>
    </div>
  );
}
