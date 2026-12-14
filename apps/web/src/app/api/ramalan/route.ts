import { NextResponse } from 'next/server';
import { ambilKondisi } from '@/lib/data';

/** Ramalan 72 jam dalam JSON, untuk keterbukaan (angka yang sama dengan halaman Kondisi). */
export const dynamic = 'force-dynamic';

export async function GET() {
  const h = await ambilKondisi();
  if (!h.ok) return NextResponse.json({ ok: false, pesan: h.pesan }, { status: 503 });
  return NextResponse.json(
    {
      ok: true,
      catatan: 'Bukan status aman. Keputusan tetap di tangan nakhoda; peringatan BMKG selalu didahulukan.',
      atribusi: 'Data gelombang: Open-Meteo.com (CC BY 4.0). Prediksi pasang surut: BIG (SRGI). Batimetri: BATNAS, BIG.',
      meta: { ...h.meta, skenario: h.meta.skenario },
      jendela_tenang: h.ramalan.jendela_tenang,
      jam: h.ramalan.jam.map((j) => ({
        waktu: j.waktu,
        input: j.input,
        tingkat_celah: j.tingkat_celah,
        tingkat_laut: j.tingkat_laut,
        persentil_celah: j.persentil_celah,
        persentil_laut: j.persentil_laut,
        jumlah_pecah: j.jumlah_pecah,
        jumlah_skenario: j.jumlah_skenario,
        rasio: [j.rasio_min, j.rasio_median, j.rasio_maks],
        H_celah: [j.H_celah_min, j.H_celah_median, j.H_celah_maks],
        jarak_pecah: j.jarak_pecah,
        fase_pasut: j.fase_pasut,
      })),
    },
    { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' } },
  );
}
