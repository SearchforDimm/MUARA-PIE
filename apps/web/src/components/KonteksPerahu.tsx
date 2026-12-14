'use client';
import { useState } from 'react';
import { konteksPerahu } from '@muara/physics';

/** Ukuran jukung dari paper Untirta (satu-satunya kelas yang ukurannya bersumber). */
const JUKUNG = { panjang: 12, lebar: 1.3 };

export function KonteksPerahu({ Hmin, Hmaks, Hmedian, perahuSaya }: { Hmin: number; Hmaks: number; Hmedian: number; perahuSaya?: { nama: string; panjang: number; lebar: number }[] }) {
  const pilihan = [
    { id: 'jukung', nama: 'Jukung (12 × 1,3 m, paper Untirta)', ...JUKUNG },
    ...(perahuSaya ?? []).map((p, i) => ({ id: `saya-${i}`, nama: `Perahu saya: ${p.nama} (${p.panjang.toLocaleString('id-ID')} × ${p.lebar.toLocaleString('id-ID')} m)`, panjang: p.panjang, lebar: p.lebar })),
    { id: 'sendiri', nama: 'Isi ukuran sendiri', panjang: 0, lebar: 0 },
  ];
  const [id, setId] = useState(pilihan[0].id);
  const [panjang, setPanjang] = useState('12');
  const [lebar, setLebar] = useState('1,3');
  const pilih = pilihan.find((p) => p.id === id)!;
  const P = id === 'sendiri' ? Number(panjang.replace(',', '.')) : pilih.panjang;
  const L = id === 'sendiri' ? Number(lebar.replace(',', '.')) : pilih.lebar;
  const valid = P >= 2 && P <= 30 && L >= 0.5 && L <= 8;
  const k = valid ? konteksPerahu(Hmedian, P, L) : null;

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="kelas-perahu" className="label-isian">
          Bandingkan dengan perahu
        </label>
        <select id="kelas-perahu" className="isian" value={id} onChange={(e) => setId(e.target.value)}>
          {pilihan.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nama}
            </option>
          ))}
        </select>
      </div>
      {id === 'sendiri' && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="pj" className="label-isian">
              Panjang (m)
            </label>
            <input id="pj" className="isian" inputMode="decimal" value={panjang} onChange={(e) => setPanjang(e.target.value)} />
          </div>
          <div>
            <label htmlFor="lb" className="label-isian">
              Lebar (m)
            </label>
            <input id="lb" className="isian" inputMode="decimal" value={lebar} onChange={(e) => setLebar(e.target.value)} />
          </div>
        </div>
      )}
      {k ? (
        <div aria-live="polite">
          <p className="text-[1.15rem]">
            Ombak di celah sekitar{' '}
            <strong className="font-display text-[1.8rem] leading-none">{k.rasio_lebar.toLocaleString('id-ID', { maximumFractionDigits: 1 })}×</strong> lebar
            perahu.
          </p>
          <p className="text-redup">
            Rentang tinggi ombak di celah {Hmin.toLocaleString('id-ID', { maximumFractionDigits: 1 })}–{Hmaks.toLocaleString('id-ID', { maximumFractionDigits: 1 })} m, nilai
            tengah {Hmedian.toLocaleString('id-ID', { maximumFractionDigits: 1 })} m.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {k.catatan.slice(1).map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p role="alert">Isi panjang 2–30 m dan lebar 0,5–8 m.</p>
      )}
      <p className="text-[0.95rem] text-redup">
        Ini informasi, bukan status aman atau tidak. Stabilitas perahu tidak dihitung karena data KM atau kurva GZ jukung tidak tersedia.
      </p>
    </div>
  );
}
