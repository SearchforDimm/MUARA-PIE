/** Kode jam di URL: "2026-12-14-20" = 14 Des 2026 pukul 20.00 WIB. */
export function isoKeKodeJam(iso: string): string {
  const d = new Date(Date.parse(iso) + 7 * 3600_000);
  return `${d.toISOString().slice(0, 10)}-${d.toISOString().slice(11, 13)}`;
}

export function kodeJamKeIso(kode: string): string | null {
  const m = kode.match(/^(\d{4}-\d{2}-\d{2})-(\d{2})$/);
  if (!m) return null;
  const t = Date.parse(`${m[1]}T${m[2]}:00:00+07:00`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function tautanJam(iso: string, replay?: string | null): string {
  return `/jam/${isoKeKodeJam(iso)}${replay ? `?replay=${encodeURIComponent(replay)}` : ''}`;
}
