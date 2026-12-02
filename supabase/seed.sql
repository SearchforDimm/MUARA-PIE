-- =============================================================================
-- MUARA-PIE · supabase/seed.sql  (idempoten: aman dijalankan berulang)
-- Jalankan: npx supabase db push --include-seed
-- Akun admin TIDAK dibuat di sini (butuh Auth API) -> scripts/seed-admin.ts
-- =============================================================================

-- Dua kelompok demo: dua kelompok sengaja disiapkan supaya isolasi antar-kelompok
-- (ketua A tidak bisa melihat anggota B) bisa didemokan ke juri.
-- Kontak Pos SAR: 115 = Call Center Basarnas. GANTI dengan nomor Pos SAR Jember
-- yang sudah dikonfirmasi sebelum demo.
insert into public.kelompok (id, nama, desa, nama_pos_sar, kontak_pos_sar) values
  ('00000000-0000-4000-8000-000000000001', 'KUB Demo Puger Kulon', 'Puger Kulon',
   'Basarnas (Call Center)', '115'),
  ('00000000-0000-4000-8000-000000000002', 'KUB Demo Puger Wetan', 'Puger Wetan',
   'Basarnas (Call Center)', '115')
on conflict (id) do nothing;

-- Skenario v1: 4 kedalaman celah x 4 gamma = 16 skenario (backtest 24 Nov 2026).
-- Ditulis langsung (bukan via RPC) karena seed berjalan sebagai postgres tanpa
-- sesi admin; jejaknya tetap dicatat manual ke audit_log.
with baru as (
  insert into public.skenario_versi (versi, parameter, alasan, aktif, dibuat_oleh)
  select 1,
         jsonb_build_object(
           'kedalaman_celah_m', jsonb_build_array(2.0, 2.5, 3.0, 3.5),
           'gamma',             jsonb_build_array(0.6, 0.7, 0.8, 0.9),
           'acuan_kedalaman',   'MSL BIG',
           'koreksi_muka_laut_openmeteo_m', -0.46,
           'arah_hadap_muara_deg', 230,
           'titik_model', jsonb_build_object('lat', -8.5413, 'lon', 113.44798),
           'titik_muara', jsonb_build_object('lat', -8.3874, 'lon', 113.4766),
           'jarak_transek_km', 17.1,
           'bmkg_override_min_kategori', 'tinggi'
         ),
         'Versi awal: kedalaman celah 2,0–3,5 m thd MSL BIG x gamma 0,6–0,9 (16 skenario), '
         'mengikuti backtest kasus kecelakaan 24 Nov 2026.',
         true,
         null
  where not exists (select 1 from public.skenario_versi)
  returning versi, parameter, alasan
)
insert into public.audit_log (aktor_id, aktor_peran, aksi, tabel, rekaman_id, data_baru, alasan)
select null, 'seed', 'skenario.seed', 'skenario_versi', versi::text,
       jsonb_build_object('versi', versi, 'parameter', parameter), alasan
from baru;
