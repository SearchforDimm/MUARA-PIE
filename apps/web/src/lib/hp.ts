/** Normalisasi nomor HP (boleh dipakai di klien). Identik dengan lib/auth.ts dan SQL. */
export function normalisasiHpKlien(p: string | null | undefined): string | null {
  const d = (p ?? '').replace(/[^0-9]/g, '');
  if (/^628[0-9]{7,11}$/.test(d)) return d;
  if (/^08[0-9]{7,11}$/.test(d)) return `62${d.slice(1)}`;
  if (/^8[0-9]{7,11}$/.test(d)) return `62${d}`;
  return null;
}
