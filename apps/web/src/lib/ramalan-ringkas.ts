import 'server-only';
import type { JamRingkas } from '@/components/FormRencana';
import { ambilKondisi } from './data';

export async function ramalanRingkas(): Promise<{ jam: JamRingkas[]; sekarang: { tingkat: number; label: string; fase: string } | null }> {
  const h = await ambilKondisi();
  if (!h.ok) return { jam: [], sekarang: null };
  const jam = h.ramalan.jam.map((j) => ({ waktu: j.waktu, tingkat: j.tingkat_celah.tingkat, fase: j.fase_pasut }));
  const s = h.ramalan.jam[0];
  return { jam, sekarang: { tingkat: s.tingkat_celah.tingkat, label: s.tingkat_celah.label, fase: s.fase_pasut } };
}
