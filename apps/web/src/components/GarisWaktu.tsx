import Link from 'next/link';
import type { HasilJamLengkap } from '@muara/physics';
import { LABEL_TINGKAT, type Tingkat } from '@muara/physics';
import { angka, bertanda, hariWib, jamWib, kunciHari, labelHariRelatif } from '@/lib/format';
import { tautanJam } from '@/lib/waktu-url';

interface Props {
  jam: HasilJamLengkap[];
  acuan: string;
  replay?: string | null;
  /** jam yang diberi bingkai (sekarang, atau jam kejadian saat kilas balik) */
  sorot?: string;
}

function judulHari(iso: string, acuan: string, replay?: string | null) {
  return replay ? hariWib(iso, { weekday: 'long' }) : labelHariRelatif(iso, acuan);
}

function jamKe(iso: string): number {
  return new Date(Date.parse(iso) + 7 * 3600_000).getUTCHours();
}

/**
 * Garis waktu 72 jam, satu baris per hari (00–23 WIB). Baris atas: plawangan
 * (mulut muara). Baris tipis: laut lepas. Kurva: muka laut (pasut).
 * Setiap kotak adalah tautan ke rincian jam itu.
 */
export function GarisWaktu({ jam, acuan, replay, sorot }: Props) {
  const hari = new Map<string, HasilJamLengkap[]>();
  for (const j of jam) {
    const k = kunciHari(j.waktu);
    hari.set(k, [...(hari.get(k) ?? []), j]);
  }
  const semuaEta = jam.map((j) => j.input.muka_laut);
  const etaMin = Math.min(...semuaEta, -1.3);
  const etaMaks = Math.max(...semuaEta, 1.3);
  const sekarang = sorot ?? jam[0]?.waktu;

  return (
    <div className="space-y-6">
      {[...hari.entries()].map(([k, isi]) => {
        const slot: (HasilJamLengkap | null)[] = Array.from({ length: 24 }, () => null);
        for (const j of isi) slot[jamKe(j.waktu)] = j;
        const ada = isi.filter(Boolean);
        const terendah = ada.reduce((a, b) => (b.input.muka_laut < a.input.muka_laut ? b : a));
        const tertinggi = ada.reduce((a, b) => (b.input.muka_laut > a.input.muka_laut ? b : a));
        // kurva pasut: koordinat 0..240 x 0..40
        const titik = slot
          .map((j, i) => (j ? `${i * 10 + 5},${(40 - ((j.input.muka_laut - etaMin) / (etaMaks - etaMin)) * 36 - 2).toFixed(1)}` : null))
          .filter(Boolean)
          .join(' ');
        return (
          <section key={k} aria-label={`${judulHari(isi[0].waktu, acuan, replay)}, ${hariWib(isi[0].waktu)}`}>
            <h3 className="mb-2 flex items-baseline gap-2 text-white">
              <span className="font-display text-[1.45rem] font-bold leading-none">{judulHari(isi[0].waktu, acuan, replay)}</span>
              <span className="text-[0.95rem] text-white/75">{hariWib(isi[0].waktu, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            </h3>
            <div className="grid grid-cols-[4.5rem_1fr] items-center gap-x-2 gap-y-1 max-sm:grid-cols-1">
              <span className="text-[0.85rem] text-white/80 max-sm:hidden">Plawangan</span>
              <ol className="grid grid-cols-24 gap-[2px]" aria-label="Kondisi plawangan per jam">
                {slot.map((j, i) =>
                  j ? (
                    <li key={i}>
                      <Link
                        href={tautanJam(j.waktu, replay)}
                        data-tingkat={j.tingkat_celah.tingkat}
                        aria-label={`${jamWib(j.waktu)} WIB, plawangan ${LABEL_TINGKAT[j.tingkat_celah.tingkat as Tingkat].toLowerCase()}, ${j.jumlah_pecah} dari ${j.jumlah_skenario} skenario pecah`}
                        title={`${jamWib(j.waktu)} · ${j.tingkat_celah.label} · ombak lepas ${angka(j.input.hs)} m · muka laut ${bertanda(j.input.muka_laut)} m`}
                        className={`bg-tk block h-11 rounded-[3px] hover:brightness-110 ${j.waktu === sekarang ? 'ring-2 ring-white ring-offset-2 ring-offset-lambung' : ''}`}
                      />
                    </li>
                  ) : (
                    <li key={i} aria-hidden="true">
                      <span className="block h-11 rounded-[3px] bg-white/[0.06]" />
                    </li>
                  ),
                )}
              </ol>
              <span className="text-[0.85rem] text-white/80 max-sm:hidden">Laut lepas</span>
              <ol className="grid grid-cols-24 gap-[2px]" aria-label="Kondisi laut lepas per jam">
                {slot.map((j, i) => (
                  <li key={i} aria-hidden={j ? undefined : true}>
                    {j ? (
                      <span
                        data-tingkat={j.tingkat_laut.tingkat}
                        title={`${jamWib(j.waktu)} · laut lepas ${j.tingkat_laut.label} · ${angka(j.input.hs)} m`}
                        className="bg-tk block h-3 rounded-[2px]"
                      >
                        <span className="sr-only">
                          {jamWib(j.waktu)}, laut lepas {j.tingkat_laut.label.toLowerCase()}
                        </span>
                      </span>
                    ) : (
                      <span className="block h-3 rounded-[2px] bg-white/[0.06]" />
                    )}
                  </li>
                ))}
              </ol>
              <span className="text-[0.85rem] text-white/80 max-sm:hidden">Pasut</span>
              <div>
                <svg viewBox="0 0 240 40" preserveAspectRatio="none" className="block h-9 w-full" aria-hidden="true">
                  <line x1="0" x2="240" y1={40 - ((0 - etaMin) / (etaMaks - etaMin)) * 36 - 2} y2={40 - ((0 - etaMin) / (etaMaks - etaMin)) * 36 - 2} stroke="rgba(255,255,255,.25)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
                  <polyline points={titik} fill="none" stroke="#9ecbff" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                </svg>
                <div className="grid grid-cols-4 text-[0.78rem] text-white/70">
                  <span>00</span>
                  <span>06</span>
                  <span>12</span>
                  <span>18</span>
                </div>
              </div>
            </div>
            <p className="mt-1 text-[0.88rem] text-white/80 sm:ml-[5rem]">
              Surut terendah {jamWib(terendah.waktu)} ({bertanda(terendah.input.muka_laut)} m), pasang tertinggi {jamWib(tertinggi.waktu)} (
              {bertanda(tertinggi.input.muka_laut)} m)
            </p>
          </section>
        );
      })}
    </div>
  );
}
