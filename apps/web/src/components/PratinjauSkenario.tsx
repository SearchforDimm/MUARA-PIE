'use client';
import { useActionState, useMemo, useState } from 'react';
import { hitungJam, type ParameterSkenario } from '@muara/physics';
import { STATUS_AWAL, type StatusAksi } from '@/lib/aksi';
import { PesanAksi, TombolKirim } from './Formulir';

interface KasusRingkas {
  id: string;
  kejadian: string;
  input: { hs: number; tm: number; arah: number | null; muka_laut: number };
}

const urai = (s: string) =>
  s
    .split(/;|\s+|,\s+/)
    .map((x) => x.trim().replace(',', '.'))
    .filter(Boolean)
    .map(Number);

const tampil = (xs: number[] | undefined) => (xs ?? []).map((x) => x.toLocaleString('id-ID')).join('; ');

/**
 * Admin mengubah skenario: wajib alasan, tersimpan sebagai versi baru (append-only).
 * "Jalankan backtest dulu": hasil mesin pada kasus kecelakaan dihitung langsung di browser
 * dengan parameter usulan, dibandingkan dengan versi aktif.
 */
export function PratinjauSkenario({ aktif, kasus, aksi }: { aktif: ParameterSkenario; kasus: KasusRingkas[]; aksi: (s: StatusAksi, fd: FormData) => Promise<StatusAksi> }) {
  const [status, kirim] = useActionState(aksi, STATUS_AWAL);
  const [kedalaman, setKedalaman] = useState(tampil(aktif.kedalaman_celah_m));
  const [gamma, setGamma] = useState(tampil(aktif.gamma));
  const [arus, setArus] = useState(tampil(aktif.arus_sungai_ms?.filter((a) => a > 0)));
  const [lihat, setLihat] = useState(false);

  const usulan = useMemo<ParameterSkenario | null>(() => {
    const k = urai(kedalaman);
    const g = urai(gamma);
    const a = urai(arus);
    if (!k.length || k.some((x) => !(x >= 0.5 && x <= 10)) || !g.length || g.some((x) => !(x >= 0.3 && x <= 1.5)) || a.some((x) => !(x >= 0 && x <= 3))) return null;
    return { ...aktif, kedalaman_celah_m: k, gamma: g, arus_sungai_ms: a.length ? [0, ...a.filter((x) => x > 0)] : [0] };
  }, [kedalaman, gamma, arus, aktif]);

  const hasil = useMemo(() => {
    if (!lihat || !usulan) return null;
    return kasus.map((c) => {
      const i = { waktu: '', ...c.input };
      return { c, lama: hitungJam(i, aktif), baru: hitungJam(i, usulan) };
    });
  }, [lihat, usulan, kasus, aktif]);

  return (
    <form action={kirim} className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label htmlFor="kedalaman" className="label-isian">
            Kedalaman celah (m thd MSL BIG)
          </label>
          <input id="kedalaman" name="kedalaman" className="isian" value={kedalaman} onChange={(e) => setKedalaman(e.target.value)} />
        </div>
        <div>
          <label htmlFor="gamma" className="label-isian">
            Indeks pecah γ
          </label>
          <input id="gamma" name="gamma" className="isian" value={gamma} onChange={(e) => setGamma(e.target.value)} />
        </div>
        <div>
          <label htmlFor="arus" className="label-isian">
            Arus Sungai Besini (m/s, opsional)
          </label>
          <input id="arus" name="arus" className="isian" value={arus} onChange={(e) => setArus(e.target.value)} placeholder="mis. 0,5; 1" />
        </div>
      </div>
      <p className="text-[0.92rem] text-redup">Pisahkan nilai dengan titik koma. Arus 0 m/s selalu ikut dihitung bila arus diisi.</p>
      {!usulan && <p role="alert" className="font-semibold text-t4">Periksa isian: kedalaman 0,5–10 m, γ 0,3–1,5, arus 0–3 m/s.</p>}
      <button type="button" className="tombol tombol-kedua" onClick={() => setLihat(true)} disabled={!usulan}>
        Jalankan backtest dulu
      </button>
      {hasil && (
        <div className="overflow-x-auto rounded-2xl bg-white">
          <table className="tabel min-w-[40rem]">
            <caption className="p-3 text-left font-semibold">Hasil mesin pada kasus kecelakaan: versi aktif lalu usulan</caption>
            <thead>
              <tr>
                <th scope="col">Kasus</th>
                <th scope="col">Rasio median</th>
                <th scope="col">Skenario pecah</th>
              </tr>
            </thead>
            <tbody>
              {hasil.map(({ c, lama, baru }) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.id}</strong> <span className="text-redup">{c.kejadian}</span>
                  </td>
                  <td>
                    {lama.rasio_median.toLocaleString('id-ID')} lalu <strong>{baru.rasio_median.toLocaleString('id-ID')}</strong>
                  </td>
                  <td>
                    {lama.jumlah_pecah}/{lama.jumlah_skenario} lalu{' '}
                    <strong>
                      {baru.jumlah_pecah}/{baru.jumlah_skenario}
                    </strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-3 pb-3 text-[0.9rem] text-redup">
            Persentil di aplikasi tetap memakai klimatologi versi 1. Bila rentang berubah banyak, bangun ulang klimatologi dengan npm run data:build.
          </p>
        </div>
      )}
      <div>
        <label htmlFor="alasan" className="label-isian">
          Alasan perubahan (wajib, tercatat di audit log)
        </label>
        <textarea id="alasan" name="alasan" className="isian min-h-24" minLength={10} required placeholder="mis. Skripsi ITS mengukur kedalaman alur 2,4–3,1 m pada 2023" />
      </div>
      <PesanAksi status={status} />
      <TombolKirim className="tombol" menunggu="Menyimpan versi…">
        Simpan sebagai versi baru
      </TombolKirim>
    </form>
  );
}
