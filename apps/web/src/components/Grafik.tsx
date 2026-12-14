/**
 * Grafik SVG kecil tanpa pustaka: dirender di server, ringan untuk HP.
 * Setiap titik punya <title> (tooltip saat disentuh/diarahkan) dan setiap grafik
 * didampingi tabel data di halaman yang memakainya.
 */
import type { ReactNode } from 'react';

export const WARNA_SERI = ['#0e2a47', '#d2691e'];

interface Sumbu {
  min: number;
  maks: number;
  langkah: number;
  format?: (x: number) => string;
  judul?: string;
}

const fmt = (x: number) => x.toLocaleString('id-ID', { maximumFractionDigits: 2 });

function tick(s: Sumbu): number[] {
  const t: number[] = [];
  for (let v = s.min; v <= s.maks + 1e-9; v += s.langkah) t.push(Math.round(v * 1000) / 1000);
  return t;
}

export function Bidang({
  lebar = 640,
  tinggi = 320,
  x,
  y,
  label,
  kiri = 56,
  children,
}: {
  kiri?: number;
  lebar?: number;
  tinggi?: number;
  x: Sumbu;
  y: Sumbu;
  label: string;
  children: (sx: (v: number) => number, sy: (v: number) => number) => ReactNode;
}) {
  const m = { kiri, kanan: 16, atas: 14, bawah: 46 };
  const w = lebar - m.kiri - m.kanan;
  const h = tinggi - m.atas - m.bawah;
  const sx = (v: number) => m.kiri + ((v - x.min) / (x.maks - x.min)) * w;
  const sy = (v: number) => m.atas + h - ((v - y.min) / (y.maks - y.min)) * h;
  return (
    <svg viewBox={`0 0 ${lebar} ${tinggi}`} className="h-auto w-full" role="img" aria-label={label}>
      {tick(y).map((v) => (
        <g key={`y${v}`}>
          <line x1={m.kiri} x2={m.kiri + w} y1={sy(v)} y2={sy(v)} stroke="#d3dbdf" strokeWidth={1} />
          <text x={m.kiri - 8} y={sy(v) + 4} textAnchor="end" fontSize={12} fill="#4f5f6d">
            {(y.format ?? fmt)(v)}
          </text>
        </g>
      ))}
      {tick(x).map((v) => (
        <text key={`x${v}`} x={sx(v)} y={m.atas + h + 18} textAnchor="middle" fontSize={12} fill="#4f5f6d">
          {(x.format ?? fmt)(v)}
        </text>
      ))}
      <line x1={m.kiri} x2={m.kiri + w} y1={m.atas + h} y2={m.atas + h} stroke="#0e2a47" strokeWidth={1.5} />
      {x.judul && (
        <text x={m.kiri + w / 2} y={tinggi - 6} textAnchor="middle" fontSize={13} fill="#0e2a47" fontWeight={600}>
          {x.judul}
        </text>
      )}
      {y.judul && (
        <text x={14} y={m.atas + h / 2} textAnchor="middle" fontSize={13} fill="#0e2a47" fontWeight={600} transform={`rotate(-90 14 ${m.atas + h / 2})`}>
          {y.judul}
        </text>
      )}
      {children(sx, sy)}
    </svg>
  );
}

export function Legenda({ seri }: { seri: { nama: string; warna: string; bentuk?: 'garis' | 'titik' | 'cincin' }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.92rem]">
      {seri.map((s) => (
        <li key={s.nama} className="flex items-center gap-2">
          <svg width="22" height="12" aria-hidden="true">
            {s.bentuk === 'titik' ? (
              <circle cx="11" cy="6" r="5" fill={s.warna} />
            ) : s.bentuk === 'cincin' ? (
              <circle cx="11" cy="6" r="4.5" fill="#fff" stroke={s.warna} strokeWidth={2} />
            ) : (
              <line x1="1" x2="21" y1="6" y2="6" stroke={s.warna} strokeWidth={3} strokeLinecap="round" />
            )}
          </svg>
          {s.nama}
        </li>
      ))}
    </ul>
  );
}
