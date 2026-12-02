-- =============================================================================
-- MUARA-PIE · 002_rls_policies.sql
-- Dua lapis pertahanan:
--   Lapis 1  GRANT  : peran Postgres (anon/authenticated) hanya diberi hak
--                     minimum per tabel/kolom. Tanpa GRANT -> "permission denied".
--   Lapis 2  RLS    : baris mana yang boleh dilihat/diubah, berdasarkan klaim JWT.
--
-- Peran aplikasi dibaca dari auth.jwt() -> 'app_metadata' (hanya bisa ditulis
-- server via secret key) -> anti-spoofing & tanpa rekursi (policy tidak perlu
-- membaca tabel profiles).
--
-- CATATAN: secret key (service_role) punya BYPASSRLS. Pemisahan kewenangan
-- hanya berlaku kalau route operasional memakai client ber-JWT user.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helper JWT (skema private, tidak terekspos API). Dipanggil sebagai
-- (select private.x()) di policy supaya dievaluasi sekali per query (initPlan),
-- bukan sekali per baris.
-- -----------------------------------------------------------------------------
create or replace function private.peran()
returns text language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
$$;

create or replace function private.kelompok()
returns uuid language sql stable set search_path = '' as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'kelompok_id', '')::uuid
$$;

-- Admin hanya diakui di level DB jika sesi sudah lolos TOTP (aal2).
-- Password admin bocor tanpa TOTP = tidak bisa membaca apa pun.
create or replace function private.admin_aal2()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

grant usage on schema private to anon, authenticated, service_role;
revoke all on all functions in schema private from public;
grant execute on function private.peran(), private.kelompok(), private.admin_aal2()
  to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- LAPIS 1: GRANT. Cabut default Supabase (semua tabel terbuka), lalu beri ulang
-- seperlunya. Default privileges juga dicabut: tabel/fungsi baru yang dibuat
-- rekan tim nanti TERTUTUP sampai diberi GRANT eksplisit (secure by default).
-- -----------------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all     on tables    from anon, authenticated;
alter default privileges in schema public revoke all     on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Data publik (read-only untuk semua, termasuk tanpa login)
grant select on public.pasut_big, public.ramalan_gelombang, public.skenario_versi,
                public.peringatan_bmkg, public.v_bmkg_status, public.v_input_fisika_72h
  to anon, authenticated;

-- Peringatan BMKG manual oleh admin (kolom terbatas; id/sumber/dibuat_oleh diisi DB)
grant insert (wilayah, kategori, tinggi_min_m, tinggi_max_m, berlaku_mulai, berlaku_sampai,
              tautan_sumber, keterangan) on public.peringatan_bmkg to authenticated;
grant update (dicabut_at) on public.peringatan_bmkg to authenticated;

-- Operasional (RLS menentukan barisnya)
grant select, insert, update, delete on public.kelompok       to authenticated;
grant select, insert, update, delete on public.perahu         to authenticated;
grant select, insert, update, delete on public.rencana_melaut to authenticated;

-- Profil: hanya boleh mengubah nama panggilan sendiri. role/kelompok/no_hp
-- TIDAK ada grant-nya -> UPDATE kolom itu langsung "permission denied".
grant select on public.profiles to authenticated;
grant update (nama_panggilan) on public.profiles to authenticated;

-- Undangan: INSERT hanya lewat RPC public.buat_undangan (003) yang membangkitkan
-- kode acak di server. Klien hanya boleh membaca & mencabut.
grant select on public.undangan to authenticated;
grant update (revoked_at) on public.undangan to authenticated;

-- Hanya admin (difilter RLS)
grant select on public.audit_log, public.pipeline_runs to authenticated;

-- login_attempts: SENGAJA tanpa grant & tanpa policy -> hanya service_role.

-- service_role tetap punya akses penuh (pipeline, seed, aktivasi akun)
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- -----------------------------------------------------------------------------
-- LAPIS 2: RLS aktif di SEMUA tabel public
-- -----------------------------------------------------------------------------
alter table public.kelompok          enable row level security;
alter table public.profiles          enable row level security;
alter table public.undangan          enable row level security;
alter table public.login_attempts    enable row level security;
alter table public.perahu            enable row level security;
alter table public.rencana_melaut    enable row level security;
alter table public.skenario_versi    enable row level security;
alter table public.audit_log         enable row level security;
alter table public.pasut_big         enable row level security;
alter table public.ramalan_gelombang enable row level security;
alter table public.peringatan_bmkg   enable row level security;
alter table public.pipeline_runs     enable row level security;

-- ---------- Data publik ----------
create policy pasut_baca_publik on public.pasut_big
  for select to anon, authenticated using (true);

create policy ramalan_baca_publik on public.ramalan_gelombang
  for select to anon, authenticated using (true);

create policy skenario_baca_publik on public.skenario_versi
  for select to anon, authenticated using (true);
-- skenario_versi: TIDAK ada policy insert/update/delete. Versi baru hanya
-- lewat RPC buat_skenario_versi (SECURITY DEFINER, wajib admin aal2 + alasan).

create policy bmkg_baca_publik on public.peringatan_bmkg
  for select to anon, authenticated using (true);

create policy bmkg_admin_buat on public.peringatan_bmkg
  for insert to authenticated
  with check ((select private.admin_aal2()) and sumber = 'manual_admin');

create policy bmkg_admin_cabut on public.peringatan_bmkg
  for update to authenticated
  using ((select private.admin_aal2()))
  with check ((select private.admin_aal2()));

-- ---------- Kelompok ----------
create policy kelompok_baca_anggota on public.kelompok
  for select to authenticated
  using (id = (select private.kelompok()) or (select private.admin_aal2()));

create policy kelompok_admin_buat on public.kelompok
  for insert to authenticated with check ((select private.admin_aal2()));

create policy kelompok_admin_ubah on public.kelompok
  for update to authenticated
  using ((select private.admin_aal2())) with check ((select private.admin_aal2()));

create policy kelompok_admin_hapus on public.kelompok
  for delete to authenticated using ((select private.admin_aal2()));

-- ---------- Profiles ----------
create policy profiles_baca_diri on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy profiles_ketua_baca_kelompok on public.profiles
  for select to authenticated
  using ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()));

create policy profiles_admin_baca on public.profiles
  for select to authenticated using ((select private.admin_aal2()));

-- SAR hanya melihat pemilik rencana yang terlambat (untuk bisa menghubungi).
create policy profiles_sar_baca_terlambat on public.profiles
  for select to authenticated
  using (
    (select private.peran()) = 'sar'
    and exists (
      select 1 from public.rencana_melaut r
      where r.nelayan_id = profiles.id
        and (r.status = 'terlambat' or (r.status <> 'pulang' and r.perkiraan_pulang < now()))
    )
  );

create policy profiles_ubah_diri on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- Undangan ----------
create policy undangan_baca_pembuat on public.undangan
  for select to authenticated using (dibuat_oleh = (select auth.uid()));

create policy undangan_ketua_baca_kelompok on public.undangan
  for select to authenticated
  using ((select private.peran()) = 'ketua'
         and target_role = 'nelayan'
         and kelompok_id = (select private.kelompok()));

create policy undangan_admin_baca on public.undangan
  for select to authenticated using ((select private.admin_aal2()));

create policy undangan_cabut on public.undangan
  for update to authenticated
  using (used_at is null and (dibuat_oleh = (select auth.uid()) or (select private.admin_aal2())))
  with check (dibuat_oleh = (select auth.uid()) or (select private.admin_aal2()));

-- ---------- Perahu ----------
-- kelompok_id diisi trigger dari profil pemilik (003), sehingga WITH CHECK di
-- bawah memeriksa kelompok ASLI pemilik, bukan nilai kiriman klien.
create policy perahu_nelayan_baca on public.perahu
  for select to authenticated using (pemilik_id = (select auth.uid()));

create policy perahu_nelayan_buat on public.perahu
  for insert to authenticated with check (pemilik_id = (select auth.uid()));

create policy perahu_nelayan_ubah on public.perahu
  for update to authenticated
  using (pemilik_id = (select auth.uid())) with check (pemilik_id = (select auth.uid()));

create policy perahu_nelayan_hapus on public.perahu
  for delete to authenticated using (pemilik_id = (select auth.uid()));

create policy perahu_ketua_baca on public.perahu
  for select to authenticated
  using ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()));

create policy perahu_ketua_catat on public.perahu
  for insert to authenticated
  with check ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()));

create policy perahu_ketua_ubah on public.perahu
  for update to authenticated
  using ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()))
  with check ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()));

create policy perahu_sar_baca_terlambat on public.perahu
  for select to authenticated
  using (
    (select private.peran()) = 'sar'
    and exists (
      select 1 from public.rencana_melaut r
      where r.perahu_id = perahu.id
        and (r.status = 'terlambat' or (r.status <> 'pulang' and r.perkiraan_pulang < now()))
    )
  );
-- Admin: SENGAJA tidak ada policy perahu.

-- ---------- Rencana melaut ----------
create policy rencana_nelayan_baca on public.rencana_melaut
  for select to authenticated using (nelayan_id = (select auth.uid()));

create policy rencana_nelayan_buat on public.rencana_melaut
  for insert to authenticated with check (nelayan_id = (select auth.uid()));

create policy rencana_nelayan_ubah on public.rencana_melaut
  for update to authenticated
  using (nelayan_id = (select auth.uid())) with check (nelayan_id = (select auth.uid()));

-- Nelayan hanya boleh menghapus (membatalkan) rencana yang belum berangkat.
create policy rencana_nelayan_batal on public.rencana_melaut
  for delete to authenticated
  using (nelayan_id = (select auth.uid()) and status = 'terjadwal');

create policy rencana_ketua_baca on public.rencana_melaut
  for select to authenticated
  using ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()));

create policy rencana_ketua_catat on public.rencana_melaut
  for insert to authenticated
  with check ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()));

create policy rencana_ketua_ubah on public.rencana_melaut
  for update to authenticated
  using ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()))
  with check ((select private.peran()) = 'ketua' and kelompok_id = (select private.kelompok()));

-- SAR: read-only, hanya yang terlambat / melewati perkiraan pulang.
create policy rencana_sar_baca_terlambat on public.rencana_melaut
  for select to authenticated
  using (
    (select private.peran()) = 'sar'
    and (status = 'terlambat' or (status <> 'pulang' and perkiraan_pulang < now()))
  );
-- Admin: SENGAJA tidak ada policy rencana_melaut.

-- ---------- Audit & kesehatan pipeline: hanya admin aal2 ----------
create policy audit_admin_baca on public.audit_log
  for select to authenticated using ((select private.admin_aal2()));

create policy pipeline_admin_baca on public.pipeline_runs
  for select to authenticated using ((select private.admin_aal2()));

-- login_attempts: RLS aktif, TANPA policy = tertolak untuk semua kecuali service_role.
