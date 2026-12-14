import { LABEL_TINGKAT, type Tingkat } from '@muara/physics';

export function LencanaTingkat({ tingkat, kecil = false }: { tingkat: number; kecil?: boolean }) {
  return (
    <span
      data-tingkat={tingkat}
      className={`bg-tk inline-flex items-center gap-2 rounded-full font-bold ${kecil ? 'px-2.5 py-0.5 text-[0.85rem]' : 'px-3.5 py-1'}`}
    >
      <TandaTingkat tingkat={tingkat} />
      {LABEL_TINGKAT[tingkat as Tingkat]}
    </span>
  );
}

/** Tanda bentuk (bukan warna saja): jumlah garis = tingkat. */
export function TandaTingkat({ tingkat }: { tingkat: number }) {
  return (
    <svg viewBox="0 0 20 12" width={20} height={12} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={i * 4} y={12 - (i + 1) * 2.4} width={3} height={(i + 1) * 2.4} rx={0.8} fill="currentColor" opacity={i < tingkat ? 1 : 0.28} />
      ))}
    </svg>
  );
}

export function SkalaTingkat() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[0.9rem]" aria-label="Arti warna">
      {[1, 2, 3, 4, 5].map((t) => (
        <li key={t} className="flex items-center gap-2">
          <span data-tingkat={t} className="bg-tk inline-block h-3.5 w-6 rounded-sm" aria-hidden="true" />
          {LABEL_TINGKAT[t as Tingkat]}
        </li>
      ))}
    </ul>
  );
}
