import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Bidang, Legenda, WARNA_SERI } from '@/components/Grafik';
import { backtest } from '@/lib/data';
import { angka, bertanda, tanggalPanjang } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Bukti',
  description: 'Apa yang sudah diuji dari mesin MUARA, apa yang belum, dan semua asumsinya.',
};

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export default function HalamanBukti() {
  const { kasus, sentinel, sentinel_ringkas: sr, banding_model: bm, musim, skenario } = backtest;
  const kasusUrut = [...kasus].sort((a, b) => b.persentil_semua_pagi - a.persentil_semua_pagi);
  const jamPasti = kasus.filter((k) => k.jenis_waktu === 'jam pasti');
  const dipakai = sentinel.filter((s) => s.dipakai);
  const ditolak = sentinel.filter((s) => !s.dipakai);

  return (
    <div className="space-y-12">
      <header className="max-w-[46rem]">
        <h1 className="font-display text-[2.8rem] font-bold leading-none md:text-[3.6rem]">Bukti</h1>
        <p className="mt-3 text-[1.2rem]">
          Apa yang sudah diuji dari mesin MUARA, apa yang belum, dan semua asumsinya. Semua angka di halaman ini dihitung ulang oleh mesin
          yang sama dengan halaman Kondisi.
        </p>
      </header>

      <nav aria-label="Isi halaman" className="flex flex-wrap gap-2">
        {[
          ['#klaim', 'Klaim kami'],
          ['#kasus', 'Studi kasus'],
          ['#satelit', 'Citra satelit'],
          ['#model', 'Model gelombang'],
          ['#musim', 'Musim'],
          ['#asumsi', 'Asumsi'],
          ['#sumber', 'Sumber data'],
        ].map(([h, l]) => (
          <a key={h} href={h} className="rounded-full border-2 border-lambung px-4 py-1.5 font-semibold no-underline hover:bg-white">
            {l}
          </a>
        ))}
      </nav>

      <section id="klaim" aria-labelledby="judul-klaim" className="papan grid gap-8 pt-5 md:grid-cols-2">
        <div>
          <h2 id="judul-klaim" className="font-display text-[2rem] font-bold">
            Yang kami klaim
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              Mesin menangkap kondisi fisik di celah: ombak lepas pantai yang meninggi dan pecah saat air surut. Kedua kecelakaan yang jamnya
              tercatat pasti ({jamPasti.map((k) => tanggalPanjang(k.waktu_utc)).join(' dan ')}) jatuh di{' '}
              {Math.round(100 - Math.min(...jamPasti.map((k) => k.persentil_semua_pagi)))}% pagi paling ganas sejak 2016.
            </li>
            <li>
              Pada citra satelit, hari yang dinilai ganas oleh mesin memang memperlihatkan zona ombak pecah yang lebih lebar ({sr.n_dipakai} citra
              yang bisa diukur).
            </li>
            <li>Setiap angka di layar bisa ditelusuri ke data asli dan rumusnya.</li>
          </ul>
        </div>
        <div>
          <h2 className="font-display text-[2rem] font-bold">Yang tidak kami klaim</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>MUARA tidak memprediksi kecelakaan. Dengan {kasus.length} kasus, klaim seperti itu tidak bisa dipertanggungjawabkan.</li>
            <li>MUARA tidak pernah menyatakan kondisi aman. Kecelakaan juga bergantung pada perahu, muatan, dan berapa banyak perahu yang keluar.</li>
            <li>Dampak di lapangan belum diukur. Tim belum menguji aplikasi bersama nelayan Puger.</li>
          </ul>
        </div>
      </section>

      <section id="kasus" aria-labelledby="judul-kasus" className="papan pt-5">
        <h2 id="judul-kasus" className="font-display text-[2rem] font-bold">
          Studi kasus kecelakaan di plawangan
        </h2>
        <p className="mt-2 max-w-[46rem]">
          Untuk setiap kasus bertanggal, mesin menghitung keganasan di celah dari arsip gelombang ERA5-Ocean dan prediksi pasut BIG, lalu
          membandingkannya dengan semua pagi (04.00–07.00 WIB) sejak 2016, dan dengan pagi di bulan yang sama. Paper Untirta mencatat 61
          kecelakaan di Puger 2014–April 2019 (26 saat berangkat, 35 saat pulang), tapi tanpa tanggal, jadi tidak bisa diuji satu per satu.
        </p>

        <figure className="mt-5 rounded-2xl bg-white p-4">
          <Bidang
            lebar={680}
            tinggi={44 + kasusUrut.length * 34}
            kiri={92}
            x={{ min: 0, maks: 100, langkah: 20, judul: 'Persentil keganasan di celah', format: (v) => `P${v}` }}
            y={{ min: 0, maks: kasusUrut.length, langkah: kasusUrut.length + 1, format: () => '' }}
            label="Persentil keganasan per kasus kecelakaan"
          >
            {(sx, sy) =>
              kasusUrut.map((k, i) => {
                const yy = sy(kasusUrut.length - i - 0.5);
                return (
                  <g key={k.id}>
                    <text x={sx(0) - 6} y={yy + 4} textAnchor="end" fontSize={12} fill="#0e2a47">
                      {k.id}
                    </text>
                    <line x1={sx(Math.min(k.persentil_semua_pagi, k.persentil_bulan_sama))} x2={sx(Math.max(k.persentil_semua_pagi, k.persentil_bulan_sama))} y1={yy} y2={yy} stroke="#9aa8b3" strokeWidth={2} />
                    <circle cx={sx(k.persentil_semua_pagi)} cy={yy} r={7} fill={WARNA_SERI[0]}>
                      <title>{`${k.id}: P${angka(k.persentil_semua_pagi, 0)} dibanding semua pagi`}</title>
                    </circle>
                    <circle cx={sx(k.persentil_bulan_sama)} cy={yy} r={6} fill="#fff" stroke={WARNA_SERI[1]} strokeWidth={2.5}>
                      <title>{`${k.id}: P${angka(k.persentil_bulan_sama, 0)} dibanding pagi bulan yang sama`}</title>
                    </circle>
                  </g>
                );
              })
            }
          </Bidang>
          <Legenda
            seri={[
              { nama: 'Dibanding semua pagi 2016–2026', warna: WARNA_SERI[0], bentuk: 'titik' },
              { nama: 'Dibanding pagi di bulan yang sama', warna: WARNA_SERI[1], bentuk: 'cincin' },
            ]}
          />
          <figcaption className="mt-2 text-[0.92rem] text-redup">Label kiri: tanggal kejadian. Urut dari yang paling ganas dibanding semua pagi.</figcaption>
        </figure>

        <div className="mt-5 overflow-x-auto rounded-2xl bg-white">
          <table className="tabel min-w-[54rem]">
            <thead>
              <tr>
                <th scope="col">Kejadian</th>
                <th scope="col">Jam dihitung</th>
                <th scope="col">Ombak lepas</th>
                <th scope="col">Pasut BIG</th>
                <th scope="col">Pecah</th>
                <th scope="col">Persentil</th>
                <th scope="col">Kilas balik</th>
              </tr>
            </thead>
            <tbody>
              {kasusUrut.map((k) => (
                <tr key={k.id} id={`kasus-${k.id}`}>
                  <td className="max-w-[18rem]">
                    <strong>{tanggalPanjang(k.waktu_utc)}</strong>
                    <br />
                    {k.kejadian}
                    {k.korban && k.korban !== '-' ? ` (${k.korban})` : ''}
                    {k.sumber && (
                      <>
                        {' '}
                        <a href={k.sumber} className="tautan text-[0.9rem]" rel="noopener noreferrer" target="_blank">
                          sumber berita
                        </a>
                      </>
                    )}
                  </td>
                  <td>
                    {k.jam_dihitung_wib} WIB
                    <br />
                    <span className="text-[0.9rem] text-redup">{k.jenis_waktu}</span>
                  </td>
                  <td>
                    {angka(k.input.hs, 2)} m, {angka(k.input.tm, 1)} s
                  </td>
                  <td>{bertanda(k.input.muka_laut)} m</td>
                  <td>
                    {k.jumlah_pecah}/{k.jumlah_skenario}
                  </td>
                  <td>
                    P{angka(k.persentil_semua_pagi, 0)} / P{angka(k.persentil_bulan_sama, 0)}
                  </td>
                  <td>
                    <Link href={`/?replay=${k.id}`} className="tautan font-semibold">
                      Putar ulang
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5 max-w-[46rem] space-y-2">
          <h3 className="font-display text-[1.5rem] font-bold">Kesimpulan jujur</h3>
          <p>Kecelakaan di plawangan terlihat dalam dua pola:</p>
          <ol className="list-decimal space-y-1 pl-6">
            <li>Swell ekstrem (2018, Agustus 2026). Ramalan laut lepas sebenarnya sudah menangkap pola ini.</li>
            <li>
              Ombak biasa bertemu surut di celah (September 2025, kemungkinan 2019). Pola inilah yang tidak tertangkap ramalan biasa, dan di
              sinilah MUARA berguna.
            </li>
          </ol>
          <p>
            Beberapa kasus tidak menonjol di model (Maret 2021, Mei dan 23 Agustus 2026). Penyebabnya bisa model gelombang yang terlalu rendah
            (untuk 2021, BMKG saat itu menyebut 2–4 m), jam kejadian yang tidak diketahui, atau faktor di luar ombak. Kasus-kasus ini tetap
            ditampilkan apa adanya.
          </p>
        </div>
      </section>

      <section id="satelit" aria-labelledby="judul-satelit" className="papan pt-5">
        <h2 id="judul-satelit" className="font-display text-[2rem] font-bold">
          Validasi dengan citra Sentinel-2
        </h2>
        <p className="mt-2 max-w-[46rem]">
          Mesin memilih 15 tanggal &ldquo;ganas&rdquo; dan 15 tanggal &ldquo;tenang&rdquo; pada pukul 10.00 WIB (satelit lewat sekitar 09.50),
          Juni–Oktober 2022–2026. Tim lalu mengukur lebar zona ombak pecah (pita buih putih) di citra pada tanggal itu, tanpa melihat nilai
          model saat mengukur. Hanya {sr.n_dipakai} dari {sr.n_total} citra yang bisa dipakai, sisanya tertutup awan.
        </p>
        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <figure className="rounded-2xl bg-white p-4">
            <Bidang
              lebar={520}
              tinggi={320}
              x={{ min: 0, maks: 100, langkah: 25, judul: 'Persentil keganasan menurut mesin', format: (v) => `P${v}` }}
              y={{ min: 0, maks: 300, langkah: 100, judul: 'Lebar zona pecah di citra (m)' }}
              label={`Grafik sebar: keganasan menurut mesin terhadap lebar zona pecah di citra, ${sr.n_dipakai} citra`}
            >
              {(sx, sy) =>
                dipakai.map((s) => (
                  <g key={s.tanggal}>
                    <circle cx={sx(s.persentil ?? 0)} cy={sy(s.lebar_pecah_m ?? 0)} r={8} fill={WARNA_SERI[0]} stroke="#fff" strokeWidth={2}>
                      <title>{`${s.tanggal}: P${angka(s.persentil, 0)}, lebar ${s.lebar_pecah_m} m`}</title>
                    </circle>
                    <text x={sx(s.persentil ?? 0) + ((s.persentil ?? 0) > 60 ? -12 : 12)} y={sy(s.lebar_pecah_m ?? 0) - 10} fontSize={12} fill="#0e2a47" textAnchor={(s.persentil ?? 0) > 60 ? 'end' : 'start'}>
                      {s.tanggal}
                    </text>
                  </g>
                ))
              }
            </Bidang>
            <figcaption className="mt-2 text-[0.95rem]">
              Korelasi peringkat Spearman ρ = {angka(sr.spearman_rho, 2)} dengan n = {sr.n_dipakai}. Dengan sampel sekecil ini dan dua kelompok
              yang terpisah jauh, angka ini hanya menunjukkan arah yang konsisten, belum kekuatan hubungan.
            </figcaption>
          </figure>
          <figure className="rounded-2xl bg-white p-4">
            <Image
              src="/bukti/perbandingan_tenang_vs_ganas.webp"
              alt="Empat citra Sentinel-2 Plawangan Puger. Kiri, 28 Agustus 2022 dan 21 September 2024, dinilai tenang oleh mesin: pita buih di pantai tipis, 12 sampai 36 meter. Kanan, 18 Juli 2025 dan 7 Agustus 2026, dinilai ganas: pita buih putih lebar 232 sampai 256 meter dan menutupi sebagian mulut celah."
              width={1378}
              height={1162}
              className="h-auto w-full rounded-lg"
            />
            <figcaption className="mt-2 text-[0.92rem] text-redup">
              Kiri tenang, kanan ganas menurut mesin. Label rasio di gambar berasal dari analisis awal sebelum refraksi ditambahkan ke mesin.
              Contains modified Copernicus Sentinel data 2022–2026.
            </figcaption>
          </figure>
        </div>
        <div className="mt-5 overflow-x-auto rounded-2xl bg-white">
          <table className="tabel min-w-[44rem]">
            <thead>
              <tr>
                <th scope="col">Tanggal citra</th>
                <th scope="col">Dipakai</th>
                <th scope="col">Lebar zona pecah</th>
                <th scope="col">Buih di celah</th>
                <th scope="col">Mesin</th>
              </tr>
            </thead>
            <tbody>
              {[...dipakai, ...ditolak].map((s) => (
                <tr key={s.tanggal}>
                  <td>{s.tanggal}</td>
                  <td>{s.dipakai ? 'ya' : `tidak, ${s.alasan_tidak_dipakai}`}</td>
                  <td>{s.lebar_pecah_m != null ? `${s.lebar_pecah_m} m` : '–'}</td>
                  <td>{s.buih_di_celah ?? '–'}</td>
                  <td>
                    {s.persentil != null ? `P${angka(s.persentil, 0)}, ${s.jumlah_pecah}/16 pecah` : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="mt-4 max-w-[46rem]">
          <summary className="cursor-pointer font-semibold">Cara mengukur, dan satu perubahan metode yang perlu diketahui</summary>
          <div className="mt-2 space-y-2">
            <p>
              Lebar zona pecah diukur dari garis pantai di sebelah barat jetty, tegak lurus pantai, sampai tepi luar pita buih yang masih
              menyambung, di tiga titik (sekitar 80, 220, dan 350 m dari jetty), lalu dirata-rata. Skala 1,575 m per piksel, dicek dengan bar
              skala 200 m.
            </p>
            <p>
              Rencana awal mengukur jarak buih lurus dari mulut celah. Ternyata hasilnya 0 m di semua tanggal, termasuk hari ganas, karena ujung
              jetty sudah berada di tepi luar zona pecah. Ukuran diganti setelah data dilihat. Kami menyebutnya terus terang karena perubahan
              seperti ini bisa membuat hasil tampak lebih baik dari sebenarnya.
            </p>
            <Image src="/bukti/cara_ukur_buih.webp" alt="Contoh garis ukur lebar zona pecah di citra Sentinel-2" width={1000} height={772} className="h-auto w-full rounded-lg" />
          </div>
        </details>
      </section>

      <section id="model" aria-labelledby="judul-model" className="papan pt-5">
        <h2 id="judul-model" className="font-display text-[2rem] font-bold">
          Dua model gelombang, satu titik
        </h2>
        <p className="mt-2 max-w-[46rem]">
          Selama {Math.round(bm.n_jam / 24)} hari ({bm.mulai_wib?.slice(0, 10)} sampai {bm.selesai_wib?.slice(0, 10)}), ramalan MFWAM yang dipakai
          MUARA dibandingkan dengan ECMWF WAM di titik lepas pantai yang sama. Selisih tinggi ombak rata-rata {angka(bm.selisih_rata_m, 2)} m
          (paling besar {angka(bm.selisih_maks_m, 2)} m), korelasi {angka(bm.korelasi, 2)}. Karena itu ECMWF layak menjadi cadangan saat MFWAM
          tidak tersedia. Pada 24 November 2026 pukul 07.00 WIB, ECMWF memberi 1,48 m, MFWAM 1,34 m, dan BMKG InaWaves 1,38 m.
        </p>
        <figure className="mt-4 rounded-2xl bg-white p-4">
          <Bidang
            lebar={760}
            tinggi={280}
            x={{ min: 0, maks: bm.seri.length - 1, langkah: 56, format: (v) => String(bm.seri[Math.round(v)]?.[0] ?? '').slice(5, 10) }}
            y={{ min: 0, maks: 3, langkah: 1, judul: 'Tinggi ombak (m)' }}
            label="Tinggi ombak ECMWF WAM dan MFWAM selama 30 hari"
          >
            {(sx, sy) => (
              <>
                {[1, 2].map((k, i) => (
                  <polyline
                    key={k}
                    fill="none"
                    stroke={WARNA_SERI[i]}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    points={bm.seri.map((r, j) => `${sx(j).toFixed(1)},${sy(Number(r[k])).toFixed(1)}`).join(' ')}
                  />
                ))}
              </>
            )}
          </Bidang>
          <Legenda
            seri={[
              { nama: 'ECMWF WAM', warna: WARNA_SERI[0] },
              { nama: 'MFWAM (MeteoFrance)', warna: WARNA_SERI[1] },
            ]}
          />
        </figure>
      </section>

      <section id="musim" aria-labelledby="judul-musim" className="papan pt-5">
        <h2 id="judul-musim" className="font-display text-[2rem] font-bold">
          Kenapa dibandingkan dengan bulan yang sama
        </h2>
        <p className="mt-2 max-w-[46rem]">
          Ombak lepas pantai paling besar pada Juni–September (nilai tengah {angka(Math.max(...musim.map((b) => b.hs_p50)), 1)} m, dibanding{' '}
          {angka(Math.min(...musim.map((b) => b.hs_p50)), 1)} m di bulan paling tenang). Tapi keganasan pagi di celah juga bergantung pada jam
          surut, yang bergeser sepanjang tahun, sehingga pagi di Januari–Februari pun sering ganas. Setiap bulan punya &ldquo;pagi biasa&rdquo;
          sendiri, jadi tingkat di halaman Kondisi membandingkan dengan pagi di bulan yang sama.
        </p>
        <figure className="mt-4 rounded-2xl bg-white p-4">
          <Bidang
            lebar={760}
            tinggi={280}
            x={{ min: 0.5, maks: 12.5, langkah: 1, format: (v) => BULAN[Math.round(v - 1)] ?? '' }}
            y={{ min: 0, maks: 2.5, langkah: 0.5, judul: 'Rasio ombak di celah' }}
            label="Rasio ombak di celah per bulan, nilai tengah dan persentil 90"
          >
            {(sx, sy) => (
              <>
                <line x1={sx(0.5)} x2={sx(12.5)} y1={sy(1)} y2={sy(1)} stroke="#0e2a47" strokeDasharray="4 4" />
                {musim.map((b) => (
                  <g key={b.bulan}>
                    <rect x={sx(b.bulan) - 13} width={12} y={sy(b.p50)} height={sy(0) - sy(b.p50)} fill={WARNA_SERI[0]} rx={3}>
                      <title>{`${BULAN[b.bulan - 1]}: nilai tengah ${angka(b.p50, 2)}`}</title>
                    </rect>
                    <rect x={sx(b.bulan) + 1} width={12} y={sy(b.p90)} height={sy(0) - sy(b.p90)} fill={WARNA_SERI[1]} rx={3}>
                      <title>{`${BULAN[b.bulan - 1]}: persentil 90 ${angka(b.p90, 2)}`}</title>
                    </rect>
                  </g>
                ))}
              </>
            )}
          </Bidang>
          <Legenda
            seri={[
              { nama: 'Nilai tengah pagi', warna: WARNA_SERI[0], bentuk: 'titik' },
              { nama: '10% pagi paling ganas (P90)', warna: WARNA_SERI[1], bentuk: 'titik' },
            ]}
          />
          <p className="mt-1 text-[0.92rem]">Garis putus-putus: batas pecah (rasio 1).</p>
          <figcaption className="mt-2 text-[0.92rem] text-redup">Pagi 04.00–07.00 WIB, ERA5-Ocean dan pasut BIG, Januari 2016 – November 2026.</figcaption>
        </figure>
      </section>

      <section id="asumsi" aria-labelledby="judul-asumsi" className="papan grid gap-8 pt-5 lg:grid-cols-2">
        <div>
          <h2 id="judul-asumsi" className="font-display text-[2rem] font-bold">
            Cara mesin menghitung
          </h2>
          <ol className="mt-3 list-decimal space-y-2 pl-6">
            <li>Ambil ramalan gelombang per jam di titik lepas pantai −8,54 / 113,45 (laut dalam, ±880 m): tinggi, periode rata-rata, arah.</li>
            <li>Ambil muka laut dari prediksi pasut BIG (datum MSL). Kedalaman celah total = kedalaman skenario + muka laut.</li>
            <li>Hitung panjang dan kecepatan gelombang dengan relasi dispersi (aproksimasi Hunt, galat di bawah 0,25%).</li>
            <li>Hitung peninggian ombak saat masuk perairan dangkal (shoaling, kekekalan fluks energi).</li>
            <li>Hitung pembelokan ombak (refraksi, hukum Snell) terhadap arah hadap muara 230°, dengan kontur dianggap sejajar pantai.</li>
            <li>Bandingkan dengan batas pecah H ≥ γ·h untuk setiap skenario kedalaman dan γ, lalu ambil nilai tengahnya.</li>
            <li>Bandingkan nilai tengah itu dengan pagi-pagi di bulan yang sama 2016–2026 untuk mendapat persentil dan tingkat.</li>
          </ol>
          <p className="mt-3 text-[0.95rem] text-redup">
            Kode mesin ada di <code>packages/physics</code> dan diuji dengan {31} unit test numerik, termasuk perbandingan dengan solusi
            dispersi eksak dan tabel teori gelombang linear.
          </p>
        </div>
        <div>
          <h2 className="font-display text-[2rem] font-bold">Asumsi dan batasan</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              Kedalaman celah tidak diketahui, jadi dihitung sebagai skenario {skenario.kedalaman_celah_m.map((x) => angka(x, 1)).join(', ')} m
              terhadap MSL BIG.
            </li>
            <li>Indeks pecah γ {skenario.gamma.map((x) => angka(x, 1)).join(', ')}.</li>
            <li>Muka laut Open-Meteo dikoreksi −0,46 m ke MSL BIG bila prediksi BIG tidak tersedia.</li>
            <li>Refraksi dihitung pada satu garis transek dengan kontur sejajar. Gumuk pasir dan jetty tidak dimodelkan.</li>
            <li>Shoaling tanpa disipasi: rasio di celah adalah indikator seberapa jauh ombak melewati batas pecah.</li>
            <li>Arus Sungai Besini belum masuk skenario aktif karena debitnya tidak ditemukan. Mesin sudah mendukungnya.</li>
            <li>Kriteria stabilitas GM perahu dibuang: paper Untirta tidak memuat data KM atau kurva GZ jukung.</li>
            <li>
              Pagar fisika pada tingkat: bila tidak ada skenario yang pecah, tingkat paling tinggi &ldquo;Sedang&rdquo;. Bila semua pecah, paling
              rendah &ldquo;Lebih berbahaya&rdquo;.
            </li>
            <li>Peringatan BMKG kategori tinggi ke atas membuat semua jam &ldquo;Paling berbahaya&rdquo;. Sebelum izin integrasi keluar, peringatan dimasukkan manual oleh admin.</li>
          </ul>
          <p className="mt-3">
            Datum pasut BIG Puger (−8,38 / 113,47): HAT +1,31, MHWS +0,90, MSL 0, MLWS −0,90, LAT −1,25 m.
          </p>
        </div>
      </section>

      <section id="sumber" aria-labelledby="judul-sumber-data" className="papan pt-5">
        <h2 id="judul-sumber-data" className="font-display text-[2rem] font-bold">
          Sumber data dan lisensi
        </h2>
        <div className="mt-3 overflow-x-auto rounded-2xl bg-white">
          <table className="tabel min-w-[40rem]">
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Sumber</th>
                <th scope="col">Ketentuan</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Ramalan gelombang per jam</td>
                <td>Open-Meteo Marine (MFWAM; cadangan ECMWF WAM)</td>
                <td>CC BY 4.0, non-komersial</td>
              </tr>
              <tr>
                <td>Arsip gelombang 2016–2026</td>
                <td>ERA5-Ocean lewat Open-Meteo (resolusi 0,5°)</td>
                <td>CC BY 4.0</td>
              </tr>
              <tr>
                <td>Pasang surut dan datum</td>
                <td>BIG, SRGI (prediksi per jam sampai 28 Jan 2027)</td>
                <td>Wajib atribusi</td>
              </tr>
              <tr>
                <td>Kedalaman laut</td>
                <td>BATNAS v1.6, BIG</td>
                <td>Wajib atribusi</td>
              </tr>
              <tr>
                <td>Citra satelit</td>
                <td>Copernicus Sentinel-2 L2A</td>
                <td>Data terbuka</td>
              </tr>
              <tr>
                <td>Peringatan dini gelombang</td>
                <td>BMKG, dimasukkan manual oleh admin dengan tautan ke halaman resmi</td>
                <td>Atribusi &ldquo;Sumber: BMKG&rdquo;; integrasi otomatis menunggu izin tertulis</td>
              </tr>
              <tr>
                <td>Kecelakaan dan data jukung</td>
                <td>Paper Untirta (2019), berita lokal yang ditautkan di tabel kasus</td>
                <td>Dikutip</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
