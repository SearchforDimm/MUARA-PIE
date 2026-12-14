/**
 * MUARA-PIE · scripts/seed-pasut.ts
 * Mengisi tabel pasut_big dari file prediksi BIG (dataset/srgi_pasut_pred). Idempoten (upsert).
 * Jalankan sekali:  npm run seed:pasut
 * Opsi: SEED_PASUT_MULAI=2025-01-01 untuk hanya mengunggah sejak tanggal tertentu.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error('❌ NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY belum diisi di apps/web/.env.local');
  process.exit(1);
}
const mulai = Date.parse(`${process.env.SEED_PASUT_MULAI ?? '2016-01-01'}T00:00:00Z`);
const folder = join(import.meta.dirname, '..', 'dataset', 'srgi_pasut_pred');
const baris = new Map<string, { waktu_utc: string; elevasi_msl_m: number; sumber_file: string }>();
for (const f of readdirSync(folder).filter((x) => x.endsWith('.txt'))) {
  for (const l of readFileSync(join(folder, f), 'utf8').split('\n')) {
    const m = l.match(/^\s*-?\d+\.\d+\s+\d+\.\d+\s+(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}):\d{2}\s+(-?\d+\.\d+)/);
    if (!m) continue;
    const t = `${m[1]}T${m[2]}:00Z`;
    if (Date.parse(t) < mulai) continue;
    baris.set(t, { waktu_utc: t, elevasi_msl_m: Number(m[3]), sumber_file: f });
  }
}
const semua = [...baris.values()].sort((a, b) => a.waktu_utc.localeCompare(b.waktu_utc));
console.log(`Mengunggah ${semua.length} jam pasut BIG (${semua[0]?.waktu_utc} … ${semua.at(-1)?.waktu_utc})`);
const sb = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
for (let i = 0; i < semua.length; i += 5000) {
  const { error } = await sb.from('pasut_big').upsert(semua.slice(i, i + 5000), { onConflict: 'waktu_utc' });
  if (error) {
    console.error(`❌ batch ${i}: ${error.message}`);
    process.exit(1);
  }
  process.stdout.write(`  ${Math.min(i + 5000, semua.length)}/${semua.length}\r`);
}
console.log('\n✅ pasut_big terisi');
