import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { adaSupabaseServer, env } from '@/lib/env';
import { ambilRamalanOpenMeteo } from '@/lib/marine';
import { supabaseAdmin } from '@/lib/supabase/admin';

/**
 * Dipanggil GitHub Actions tiap jam (Bearer CRON_SECRET):
 *   1) ambil ramalan Open-Meteo (MFWAM, cadangan ECMWF) → upsert ramalan_gelombang
 *   2) catat pipeline_runs
 *   3) jalankan muara_maintenance() sebagai cadangan pg_cron (status terlambat + retensi)
 */
export const dynamic = 'force-dynamic';

function sah(req: NextRequest): boolean {
  const h = req.headers.get('authorization') ?? '';
  const harap = `Bearer ${env.cronSecret}`;
  if (!env.cronSecret || h.length !== harap.length) return false;
  return timingSafeEqual(Buffer.from(h), Buffer.from(harap));
}

async function jalankan(req: NextRequest) {
  if (!sah(req)) return NextResponse.json({ galat: 'tidak berwenang' }, { status: 401 });
  if (!adaSupabaseServer()) return NextResponse.json({ galat: 'Supabase belum dikonfigurasi' }, { status: 503 });
  const sb = supabaseAdmin();
  const mulai = Date.now();
  const { data: run } = await sb.from('pipeline_runs').insert({ pemicu: req.headers.get('x-pemicu') ?? 'github_actions' }).select('id').single();
  try {
    const hasil = await ambilRamalanOpenMeteo(false);
    const baris = hasil.baris.map((b) => ({ ...b, pipeline_run_id: run?.id ?? null, diambil_at: new Date().toISOString() }));
    const { error } = await sb.from('ramalan_gelombang').upsert(baris, { onConflict: 'waktu_utc' });
    if (error) throw new Error(error.message);
    const { data: m } = await sb.rpc('muara_maintenance');
    await sb
      .from('pipeline_runs')
      .update({
        selesai_at: new Date().toISOString(),
        status: hasil.status,
        model_dipakai: hasil.model,
        baris_upsert: baris.length,
        durasi_ms: Date.now() - mulai,
        detail: { galat_sumber: hasil.galat, maintenance: m ?? null },
      })
      .eq('id', run?.id ?? -1);
    return NextResponse.json({ ok: true, model: hasil.model, baris: baris.length, maintenance: m ?? null });
  } catch (e) {
    const pesan = e instanceof Error ? e.message : String(e);
    await sb
      .from('pipeline_runs')
      .update({ selesai_at: new Date().toISOString(), status: 'failed', pesan_error: pesan.slice(0, 500), durasi_ms: Date.now() - mulai })
      .eq('id', run?.id ?? -1);
    await sb.rpc('muara_maintenance');
    return NextResponse.json({ ok: false, galat: pesan }, { status: 502 });
  }
}

export const GET = jalankan;
export const POST = jalankan;
