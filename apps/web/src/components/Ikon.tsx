/** Ikon garis sederhana (stroke), dekoratif kecuali diberi label. */
import type { SVGProps } from 'react';

const JALUR: Record<string, string> = {
  kondisi: 'M3 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 3 2M3 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 3 2M12 3v6m-3-3 3 3 3-3',
  peta: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13.5m6-11v13.5',
  melaut: 'M3 17h18l-2.5 3.5h-13L3 17Zm9-13v13M12 4l6 9h-6',
  bukti: 'M9 3h6l1 3h3a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3l1-3Zm-1 11 3 3 5-6',
  akun: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9c0-3.9 3.1-7 7-7s7 3.1 7 7',
  telepon: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
  pesan: 'M4 5h16v11H8l-4 4V5Z',
  kembali: 'M15 5 8 12l7 7',
  lanjut: 'm9 5 7 7-7 7',
  peringatan: 'M12 3 2 20h20L12 3Zm0 6v5m0 3v.5',
  panah: 'M12 4v16m0 0-5-5m5 5 5-5',
  keluar: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11',
  plus: 'M12 5v14M5 12h14',
  jam: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2',
  perahu: 'M3 15h18l-3 5H6l-3-5Zm4-3h10l-1-5H8l-1 5Z',
  kelompok: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6.5 9c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14c2 .7 3.5 2.6 3.5 6',
  sar: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5.6 5.6l3.6 3.6m5.6 5.6 3.6 3.6m0-12.8-3.6 3.6m-5.6 5.6-3.6 3.6',
  kunci: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5V11Z',
};

export function Ikon({ nama, label, ...p }: { nama: keyof typeof JALUR | string; label?: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      {...p}
    >
      <path d={JALUR[nama] ?? ''} />
    </svg>
  );
}
