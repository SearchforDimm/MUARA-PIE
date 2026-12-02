-- =============================================================================
-- MUARA-PIE · supabase/tests/fase1_verifikasi.sql
-- Verifikasi skema + RLS + pemisahan kewenangan, LANGSUNG di database.
--
-- Cara pakai: tempel SELURUH isi file ke Supabase Dashboard -> SQL Editor -> Run.
-- (atau: psql "$DB_URL" -f supabase/tests/fase1_verifikasi.sql)
--
-- Prasyarat: migrasi 001–004 sudah diterapkan.
--
-- Aman untuk database produksi: semua data uji (user, kelompok, rencana, dll.)
-- dibuat di dalam sub-transaksi yang SELALU di-rollback di akhir. Yang tersisa
-- hanya tabel sementara _hasil_fase1 (hilang saat koneksi ditutup).
--
-- Cara kerja impersonasi: sama seperti PostgREST -> `set local role <peran>` +
-- `request.jwt.claims` berisi JWT tiruan. Jadi yang diuji adalah GRANT + RLS asli.
-- =============================================================================
create temp table if not exists _hasil_fase1 (no int, status text, tes text, detail text);
truncate _hasil_fase1;

do $tes$
declare
  h      text[] := '{}';
  ka     uuid := gen_random_uuid();   -- kelompok A
  kb     uuid := gen_random_uuid();   -- kelompok B
  u_na1  uuid := gen_random_uuid();   -- nelayan A1
  u_na2  uuid := gen_random_uuid();   -- nelayan A2
  u_ka   uuid := gen_random_uuid();   -- ketua A
  u_nb1  uuid := gen_random_uuid();   -- nelayan B1
  u_adm  uuid := gen_random_uuid();   -- admin
  u_sar  uuid := gen_random_uuid();   -- mitra SAR
  u_gt   uuid := gen_random_uuid();   -- user yang dibuat dengan pola 2-langkah GoTrue
  p_a1 uuid; p_a2 uuid; p_b1 uuid;
  r_a1 uuid; r_a2 uuid; r_late_a uuid; r_late_b uuid; r_lama uuid;
  j_anon jsonb := '{"role":"anon"}';
  j_na1 jsonb; j_ka jsonb; j_adm2 jsonb; j_adm1 jsonb; j_sar jsonb;
  j_svc jsonb := '{"role":"service_role"}';
  n bigint; v text; v2 text; b boolean; x jsonb; jam0 timestamptz;
  v_kode text; v_versi_awal int;
  v_ctx text;
begin
  begin -- ======== sub-transaksi: SEMUA di bawah ini di-rollback di akhir ========

  -- ---------- helper ----------
  create schema tes_muara;
  grant usage on schema tes_muara to anon, authenticated, service_role;

  create function tes_muara.sebagai(p_klaim jsonb) returns void language plpgsql as $f$
  begin
    execute format('set local role %I', p_klaim ->> 'role');
    perform set_config('request.jwt.claims', p_klaim::text, true);
  end $f$;

  create function tes_muara.sebagai_postgres() returns void language plpgsql as $f$
  begin
    reset role;
    perform set_config('request.jwt.claims', '', true);
  end $f$;

  create function tes_muara.cek(p_nama text, p_lulus boolean, p_detail text default '') returns text
  language sql as $f$
    select case when coalesce(p_lulus, false) then 'LULUS' else 'GAGAL' end || '|' || p_nama || '|' || coalesce(p_detail, '')
  $f$;

  -- jalankan SQL, kembalikan NULL jika sukses atau teks galat jika gagal
  create function tes_muara.galat(p_sql text) returns text language plpgsql as $f$
  begin
    execute p_sql;
    return null;
  exception when others then
    return sqlstate || ' ' || sqlerrm;
  end $f$;

  create function tes_muara.angka(p_sql text) returns bigint language plpgsql as $f$
  declare n bigint;
  begin
    execute p_sql into n;
    return n;
  end $f$;

  grant execute on all functions in schema tes_muara to anon, authenticated, service_role;

  -- ---------- data uji (sebagai postgres) ----------
  insert into public.kelompok (id, nama, desa) values (ka, 'KUB Uji A', 'Desa Uji A'), (kb, 'KUB Uji B', 'Desa Uji B');

  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
    ('00000000-0000-0000-0000-000000000000', u_na1, 'authenticated', 'authenticated', '628999100001@nelayan.muara.internal',
     jsonb_build_object('role','nelayan','kelompok_id',ka), '{"nama_panggilan":"Uji A1"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_na2, 'authenticated', 'authenticated', '628999100002@nelayan.muara.internal',
     jsonb_build_object('role','nelayan','kelompok_id',ka), '{"nama_panggilan":"Uji A2"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_ka,  'authenticated', 'authenticated', '628999100003@nelayan.muara.internal',
     jsonb_build_object('role','ketua','kelompok_id',ka), '{"nama_panggilan":"Ketua Uji A"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_nb1, 'authenticated', 'authenticated', '628999100004@nelayan.muara.internal',
     jsonb_build_object('role','nelayan','kelompok_id',kb), '{"nama_panggilan":"Uji B1"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_adm, 'authenticated', 'authenticated', 'tes-admin-fase1@muara.test',
     jsonb_build_object('role','admin'), '{"nama_panggilan":"Admin Uji"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', u_sar, 'authenticated', 'authenticated', '628999100005@nelayan.muara.internal',
     jsonb_build_object('role','sar'), '{"nama_panggilan":"SAR Uji"}', now(), now());

  -- Tiru alur 2-langkah GoTrue createUser: INSERT tanpa role, lalu UPDATE app_metadata
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', u_gt, 'authenticated', 'authenticated', '628999100006@nelayan.muara.internal',
            '{"provider":"email","providers":["email"]}', '{"nama_panggilan":"Uji GoTrue"}', now(), now());
  update auth.users set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('role','nelayan','kelompok_id',kb)
    where id = u_gt;
  h := h || tes_muara.cek('deferred: profil BELUM dibuat sebelum COMMIT',
        not exists (select 1 from public.profiles where id in (u_na1, u_gt)));

  -- Jalankan trigger yang ditunda sekarang (setara dengan saat COMMIT)
  set constraints all immediate;

  h := h || tes_muara.cek('trigger auth.users -> profiles otomatis',
        (select count(*) from public.profiles where id in (u_na1,u_na2,u_ka,u_nb1,u_adm,u_sar)) = 6);
  h := h || tes_muara.cek('alur GoTrue 2-langkah (INSERT lalu UPDATE app_metadata) -> profil benar',
        (select role::text || '/' || (kelompok_id = kb)::text from public.profiles where id = u_gt) = 'nelayan/true');
  h := h || tes_muara.cek('profil: no HP diambil dari email sintetis',
        (select no_hp_normalized from public.profiles where id = u_na1) = '628999100001');
  v := tes_muara.galat(format($q$insert into auth.users (id, aud, role, email, raw_app_meta_data)
         values (%L, 'authenticated', 'authenticated', 'tanpa-peran@muara.test', '{"provider":"email"}')$q$, gen_random_uuid()));
  h := h || tes_muara.cek('akun tanpa app_metadata.role ditolak (saat COMMIT)', v like '%app_metadata.role%', v);

  insert into public.perahu (pemilik_id, kelompok_id, nama, kelas, panjang_m, lebar_m, dicatat_oleh)
    values (u_na1, ka, 'Perahu A1', 'jukung', 12, 1.3, u_na1) returning id into p_a1;
  insert into public.perahu (pemilik_id, kelompok_id, nama, kelas, panjang_m, lebar_m, dicatat_oleh)
    values (u_na2, ka, 'Perahu A2', 'jukung', 11, 1.2, u_na2) returning id into p_a2;
  insert into public.perahu (pemilik_id, kelompok_id, nama, kelas, panjang_m, lebar_m, dicatat_oleh)
    values (u_nb1, kb, 'Perahu B1', 'sekoci', 9, 2.0, u_nb1) returning id into p_b1;

  insert into public.rencana_melaut (nelayan_id, kelompok_id, perahu_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan, status, dicatat_oleh)
    values (u_na1, ka, p_a1, 2, now() + interval '2 hours', now() + interval '10 hours', 'zona uji', 'terjadwal', u_na1) returning id into r_a1;
  insert into public.rencana_melaut (nelayan_id, kelompok_id, perahu_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan, status, dicatat_oleh)
    values (u_na2, ka, p_a2, 2, now() - interval '2 hours', now() + interval '6 hours', 'zona uji', 'di_laut', u_na2) returning id into r_a2;
  insert into public.rencana_melaut (nelayan_id, kelompok_id, perahu_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan, status, dicatat_oleh)
    values (u_na2, ka, p_a2, 3, now() - interval '9 hours', now() - interval '30 minutes', 'zona uji', 'di_laut', u_na2) returning id into r_late_a;
  insert into public.rencana_melaut (nelayan_id, kelompok_id, perahu_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan, status, dicatat_oleh)
    values (u_nb1, kb, p_b1, 2, now() - interval '10 hours', now() - interval '1 hour', 'zona uji', 'terlambat', u_nb1) returning id into r_late_b;
  insert into public.rencana_melaut (nelayan_id, kelompok_id, perahu_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan, status, dicatat_oleh, created_at)
    values (u_na1, ka, p_a1, 1, now() - interval '100 days', now() - interval '100 days' + interval '5 hours', 'zona uji', 'pulang', u_na1, now() - interval '100 days')
    returning id into r_lama;

  j_na1  := jsonb_build_object('sub', u_na1, 'role','authenticated', 'aal','aal1', 'app_metadata', jsonb_build_object('role','nelayan','kelompok_id',ka));
  j_ka   := jsonb_build_object('sub', u_ka,  'role','authenticated', 'aal','aal1', 'app_metadata', jsonb_build_object('role','ketua','kelompok_id',ka));
  j_adm2 := jsonb_build_object('sub', u_adm, 'role','authenticated', 'aal','aal2', 'app_metadata', jsonb_build_object('role','admin'));
  j_adm1 := jsonb_build_object('sub', u_adm, 'role','authenticated', 'aal','aal1', 'app_metadata', jsonb_build_object('role','admin'));
  j_sar  := jsonb_build_object('sub', u_sar, 'role','authenticated', 'aal','aal1', 'app_metadata', jsonb_build_object('role','sar'));
  select coalesce(max(versi), 0) into v_versi_awal from public.skenario_versi;

  -- =================== PUBLIK (anon) ===================
  perform tes_muara.sebagai(j_anon);
  h := h || tes_muara.cek('anon: boleh baca skenario_versi', tes_muara.angka('select count(*) from public.skenario_versi') >= 1);
  v := tes_muara.galat('select 1 from public.v_input_fisika_72h limit 1');
  h := h || tes_muara.cek('anon: boleh baca v_input_fisika_72h', v is null, v);
  foreach v2 in array array['profiles','rencana_melaut','perahu','kelompok','undangan','login_attempts','audit_log','pipeline_runs'] loop
    v := tes_muara.galat(format('select 1 from public.%I limit 1', v2));
    h := h || tes_muara.cek('anon: DITOLAK baca ' || v2, v like '42501%', v);
  end loop;
  v := tes_muara.galat($q$insert into public.ramalan_gelombang (waktu_utc, model, wave_height_m) values (now(), 'ecmwf_wam', 1)$q$);
  h := h || tes_muara.cek('anon: DITOLAK tulis ramalan_gelombang', v like '42501%', v);
  v := tes_muara.galat($q$select public.buat_undangan('nelayan', '081299990001')$q$);
  h := h || tes_muara.cek('anon: DITOLAK panggil buat_undangan', v like '42501%', v);
  perform tes_muara.sebagai_postgres();

  -- =================== NELAYAN A1 ===================
  perform tes_muara.sebagai(j_na1);
  h := h || tes_muara.cek('nelayan: hanya melihat profil sendiri', tes_muara.angka('select count(*) from public.profiles') = 1);
  h := h || tes_muara.cek('nelayan: hanya melihat perahu sendiri',
        tes_muara.angka('select count(*) from public.perahu') = 1
        and tes_muara.angka(format('select count(*) from public.perahu where id = %L', p_a1)) = 1);
  h := h || tes_muara.cek('nelayan: TIDAK melihat rencana nelayan lain',
        tes_muara.angka(format('select count(*) from public.rencana_melaut where nelayan_id <> %L', u_na1)) = 0);
  v := tes_muara.galat(format($q$insert into public.perahu (pemilik_id, kelompok_id, nama, kelas, panjang_m, lebar_m) values (%L, %L, 'Spoof', 'jukung', 10, 1.2)$q$, u_na1, kb));
  h := h || tes_muara.cek('nelayan: tambah perahu sendiri OK', v is null, v);
  v := tes_muara.galat(format($q$insert into public.perahu (pemilik_id, nama, kelas, panjang_m, lebar_m) values (%L, 'Curian', 'jukung', 10, 1.2)$q$, u_nb1));
  h := h || tes_muara.cek('nelayan: DITOLAK tambah perahu atas nama orang lain', v is not null, v);
  v := tes_muara.galat(format($q$insert into public.rencana_melaut (nelayan_id, perahu_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan) values (%L, %L, 2, now()+interval '1 hour', now()+interval '8 hours', 'zona uji')$q$, u_na1, p_a2));
  h := h || tes_muara.cek('nelayan: DITOLAK rencana dengan perahu milik orang lain', v is not null, v);
  v := tes_muara.galat(format($q$insert into public.rencana_melaut (nelayan_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan) values (%L, 2, now()+interval '1 hour', now()+interval '8 hours', 'uji-hapus')$q$, u_na1));
  h := h || tes_muara.cek('nelayan: buat rencana sendiri OK', v is null, v);
  v := tes_muara.galat(format($q$insert into public.rencana_melaut (nelayan_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan, status) values (%L, 2, now(), now()+interval '8 hours', 'zona uji', 'pulang')$q$, u_na1));
  h := h || tes_muara.cek('nelayan: DITOLAK rencana baru berstatus pulang', v is not null, v);
  v := tes_muara.galat(format($q$update public.rencana_melaut set status = 'terlambat' where id = %L$q$, r_a1));
  h := h || tes_muara.cek('nelayan: DITOLAK menandai dirinya terlambat (hanya sistem)', v is not null, v);
  v := tes_muara.galat(format($q$update public.profiles set role = 'admin' where id = %L$q$, u_na1));
  h := h || tes_muara.cek('nelayan: DITOLAK ubah role sendiri', v like '42501%', v);
  n := tes_muara.angka(format($q$with u as (update public.profiles set nama_panggilan = 'Darman' where id = %L returning 1) select count(*) from u$q$, u_na1));
  h := h || tes_muara.cek('nelayan: boleh ubah nama panggilan sendiri', n = 1);
  n := tes_muara.angka(format($q$with d as (delete from public.rencana_melaut where id = %L returning 1) select count(*) from d$q$, r_a2));
  h := h || tes_muara.cek('nelayan: TIDAK bisa hapus rencana orang lain', n = 0);
  n := tes_muara.angka($q$with d as (delete from public.rencana_melaut where zona_tujuan = 'uji-hapus' returning 1) select count(*) from d$q$);
  h := h || tes_muara.cek('nelayan: boleh batalkan rencana sendiri (terjadwal)', n = 1);
  v := tes_muara.galat($q$select public.buat_skenario_versi('{"kedalaman_celah_m":[2],"gamma":[0.7]}', 'alasan cukup panjang')$q$);
  h := h || tes_muara.cek('nelayan: DITOLAK buat skenario', v is not null, v);
  v := tes_muara.galat($q$select public.buat_undangan('nelayan', '081299990007')$q$);
  h := h || tes_muara.cek('nelayan: DITOLAK buat undangan', v is not null, v);
  h := h || tes_muara.cek('nelayan: audit_log tidak terlihat', tes_muara.angka('select count(*) from public.audit_log') = 0);
  v := tes_muara.galat('select public.muara_maintenance()');
  h := h || tes_muara.cek('nelayan: DITOLAK jalankan maintenance', v like '42501%', v);
  perform tes_muara.sebagai_postgres();

  h := h || tes_muara.cek('anti-spoofing: kelompok_id perahu dipaksa ke kelompok asli pemilik',
        (select kelompok_id from public.perahu where nama = 'Spoof') = ka);

  -- =================== KETUA A ===================
  perform tes_muara.sebagai(j_ka);
  n := tes_muara.angka('select count(*) from public.rencana_melaut');
  h := h || tes_muara.cek('ketua: melihat semua rencana kelompoknya',
        n = (select count(*) from public.rencana_melaut where kelompok_id = ka), 'n=' || n);
  h := h || tes_muara.cek('ketua: TIDAK melihat rencana kelompok lain',
        tes_muara.angka(format('select count(*) from public.rencana_melaut where kelompok_id = %L', kb)) = 0);
  h := h || tes_muara.cek('ketua: melihat profil anggota kelompoknya saja',
        tes_muara.angka('select count(*) from public.profiles') = 3);
  v := tes_muara.galat(format($q$insert into public.rencana_melaut (nelayan_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan) values (%L, 2, now()+interval '1 hour', now()+interval '8 hours', 'dicatat-ketua')$q$, u_na1));
  h := h || tes_muara.cek('ketua: boleh catat rencana atas nama anggota', v is null, v);
  v := tes_muara.galat(format($q$insert into public.rencana_melaut (nelayan_id, jumlah_awak, jam_berangkat, perkiraan_pulang, zona_tujuan) values (%L, 2, now()+interval '1 hour', now()+interval '8 hours', 'zona uji')$q$, u_nb1));
  h := h || tes_muara.cek('ketua: DITOLAK catat rencana kelompok lain', v is not null, v);
  begin
    select kode into v_kode from public.buat_undangan('nelayan', '0812-9999-0001');
  exception when others then v_kode := null; v := sqlerrm;
  end;
  h := h || tes_muara.cek('ketua: buat undangan nelayan -> kode XXXX-XXXX', v_kode ~ '^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$', coalesce(v_kode, v));
  v := tes_muara.galat($q$select public.buat_undangan('ketua', '081299990008')$q$);
  h := h || tes_muara.cek('ketua: DITOLAK undang sesama ketua', v is not null, v);
  v := tes_muara.galat($q$select public.buat_skenario_versi('{"kedalaman_celah_m":[2],"gamma":[0.7]}', 'ketua coba ubah model')$q$);
  h := h || tes_muara.cek('ketua: DITOLAK ubah skenario/model', v is not null, v);
  v := tes_muara.galat($q$update public.skenario_versi set alasan = 'diubah diam-diam'$q$);
  h := h || tes_muara.cek('ketua: DITOLAK update langsung skenario_versi', v like '42501%', v);
  perform tes_muara.sebagai_postgres();
  h := h || tes_muara.cek('ketua: kolom dicatat_oleh terisi ketua (bukan anggota)',
        (select dicatat_oleh from public.rencana_melaut where zona_tujuan = 'dicatat-ketua') = u_ka);
  h := h || tes_muara.cek('undangan: DB hanya menyimpan hash kode',
        not exists (select 1 from public.undangan where kode_hash = v_kode)
        and exists (select 1 from public.undangan where kode_hash = encode(extensions.digest(replace(v_kode,'-',''),'sha256'),'hex')));

  -- =================== ADMIN (aal2, sudah TOTP) ===================
  perform tes_muara.sebagai(j_adm2);
  h := h || tes_muara.cek('admin: TIDAK bisa membaca rencana_melaut', tes_muara.angka('select count(*) from public.rencana_melaut') = 0);
  h := h || tes_muara.cek('admin: TIDAK bisa membaca perahu', tes_muara.angka('select count(*) from public.perahu') = 0);
  v := tes_muara.galat($q$update public.ramalan_gelombang set wave_height_m = 0.1$q$);
  h := h || tes_muara.cek('admin: DITOLAK mengubah angka ramalan_gelombang', v like '42501%', v);
  v := tes_muara.galat($q$insert into public.pasut_big (waktu_utc, elevasi_msl_m, sumber_file) values ('2030-01-01', 0, 'x')$q$);
  h := h || tes_muara.cek('admin: DITOLAK menulis pasut_big', v like '42501%', v);
  v := tes_muara.galat($q$select public.buat_skenario_versi('{"kedalaman_celah_m":[2,3],"gamma":[0.7]}', 'pendek')$q$);
  h := h || tes_muara.cek('admin: skenario tanpa alasan >=10 karakter ditolak', v is not null, v);
  v := tes_muara.galat($q$select public.buat_skenario_versi('{"kedalaman_celah_m":"dua"}', 'parameter rusak harus ditolak')$q$);
  h := h || tes_muara.cek('admin: skenario dengan parameter rusak ditolak', v is not null, v);
  v := tes_muara.galat($q$select public.buat_skenario_versi('{"kedalaman_celah_m":[2.0,2.5,3.0],"gamma":[0.6,0.8]}', 'Uji Fase 1: mempersempit rentang kedalaman')$q$);
  h := h || tes_muara.cek('admin: buat versi skenario baru via RPC OK', v is null, v);
  h := h || tes_muara.cek('admin: audit_log terbaca', tes_muara.angka('select count(*) from public.audit_log') > 0);
  v := tes_muara.galat(format($q$select public.buat_undangan('ketua', '081299990002', %L)$q$, kb));
  h := h || tes_muara.cek('admin: buat undangan ketua OK', v is null, v);
  v := tes_muara.galat($q$select public.buat_undangan('nelayan', '081299990003')$q$);
  h := h || tes_muara.cek('admin: DITOLAK undang nelayan langsung (wewenang ketua)', v is not null, v);
  v := tes_muara.galat($q$insert into public.peringatan_bmkg (wilayah, kategori, berlaku_mulai, berlaku_sampai, tautan_sumber)
                          values ('perairan_jember', 'tinggi', now() - interval '1 hour', now() + interval '1 hour', 'https://maritim.bmkg.go.id')$q$);
  h := h || tes_muara.cek('admin: nyalakan override BMKG manual OK', v is null, v);
  perform tes_muara.sebagai_postgres();

  h := h || tes_muara.cek('skenario: versi naik +1 dan tepat SATU aktif',
        (select max(versi) from public.skenario_versi) = v_versi_awal + 1
        and (select count(*) from public.skenario_versi where aktif) = 1
        and (select versi from public.skenario_versi where aktif) = v_versi_awal + 1);
  h := h || tes_muara.cek('skenario: RPC menulis audit_log dengan alasan',
        exists (select 1 from public.audit_log where aksi = 'skenario.buat' and rekaman_id = (v_versi_awal + 1)::text
                and alasan like 'Uji Fase 1%' and aktor_id = u_adm));
  h := h || tes_muara.cek('audit: dibuat_oleh peringatan BMKG = admin',
        (select dibuat_oleh from public.peringatan_bmkg order by id desc limit 1) = u_adm);
  h := h || tes_muara.cek('audit: log undangan tanpa kode_hash & no HP (PII)',
        not exists (select 1 from public.audit_log where tabel = 'undangan'
                    and (data_baru ? 'kode_hash' or data_baru ? 'no_hp_target')));

  -- =================== ADMIN tanpa TOTP (aal1) ===================
  perform tes_muara.sebagai(j_adm1);
  h := h || tes_muara.cek('admin aal1: audit_log TIDAK terbaca', tes_muara.angka('select count(*) from public.audit_log') = 0);
  v := tes_muara.galat($q$select public.buat_skenario_versi('{"kedalaman_celah_m":[2],"gamma":[0.7]}', 'tanpa totp harus ditolak')$q$);
  h := h || tes_muara.cek('admin aal1: DITOLAK buat skenario', v is not null, v);
  perform tes_muara.sebagai_postgres();

  -- =================== MITRA SAR ===================
  perform tes_muara.sebagai(j_sar);
  n := tes_muara.angka('select count(*) from public.rencana_melaut');
  h := h || tes_muara.cek('SAR: hanya melihat rencana terlambat',
        n = 2 and tes_muara.angka(format('select count(*) from public.rencana_melaut where id in (%L,%L)', r_late_a, r_late_b)) = 2,
        'n=' || n);
  h := h || tes_muara.cek('SAR: melihat profil pemilik rencana terlambat saja',
        tes_muara.angka('select count(*) from public.profiles') = 3); -- dirinya + A2 + B1
  n := tes_muara.angka(format($q$with u as (update public.rencana_melaut set status = 'pulang' where id = %L returning 1) select count(*) from u$q$, r_late_b));
  h := h || tes_muara.cek('SAR: read-only (update tidak berpengaruh)', n = 0);
  perform tes_muara.sebagai_postgres();

  -- =================== IMMUTABLE / APPEND-ONLY (bahkan untuk postgres) ===================
  v := tes_muara.galat('update public.audit_log set aksi = $$x$$');
  h := h || tes_muara.cek('audit_log: UPDATE ditolak', v is not null, v);
  v := tes_muara.galat('delete from public.audit_log');
  h := h || tes_muara.cek('audit_log: DELETE ditolak', v is not null, v);
  v := tes_muara.galat('delete from public.skenario_versi');
  h := h || tes_muara.cek('skenario_versi: DELETE ditolak', v is not null, v);
  v := tes_muara.galat($q$update public.skenario_versi set parameter = '{}' where aktif$q$);
  h := h || tes_muara.cek('skenario_versi: ubah parameter ditolak', v is not null, v);

  -- =================== FUNGSI SERVER (service_role) ===================
  perform tes_muara.sebagai(j_svc);
  v := tes_muara.galat($q$select public.klaim_undangan('ZZZZ-ZZZZ', '081299990001')$q$);
  h := h || tes_muara.cek('klaim undangan: kode salah ditolak', v like '%UNDANGAN_TIDAK_VALID%', v);
  v := tes_muara.galat(format($q$select public.klaim_undangan(%L, '081299990099')$q$, v_kode));
  h := h || tes_muara.cek('klaim undangan: kode benar + HP lain ditolak', v like '%UNDANGAN_TIDAK_VALID%', v);
  select target_role::text into v2 from public.klaim_undangan(lower(v_kode), '+62 812-9999-0001');
  h := h || tes_muara.cek('klaim undangan: kode benar + HP benar (format bebas) OK', v2 = 'nelayan', v2);
  v := tes_muara.galat(format($q$select public.klaim_undangan(%L, '081299990001')$q$, v_kode));
  h := h || tes_muara.cek('klaim undangan: kode sekali pakai', v like '%UNDANGAN_TIDAK_VALID%', v);

  for i in 1..5 loop perform public.catat_login_gagal('081299990009'); end loop;
  h := h || tes_muara.cek('brute-force: 5x gagal -> terkunci ~15 menit',
        public.cek_kunci_login('6281299990009') between now() + interval '14 minutes' and now() + interval '16 minutes');
  perform public.reset_login_gagal('081299990009');
  h := h || tes_muara.cek('brute-force: reset setelah login sukses', public.cek_kunci_login('081299990009') is null);

  x := public.muara_maintenance();
  perform tes_muara.sebagai_postgres();
  h := h || tes_muara.cek('maintenance: di_laut lewat perkiraan_pulang -> terlambat',
        (select status::text from public.rencana_melaut where id = r_late_a) = 'terlambat', x::text);
  h := h || tes_muara.cek('maintenance: rencana > 90 hari dihapus',
        not exists (select 1 from public.rencana_melaut where id = r_lama));
  h := h || tes_muara.cek('maintenance: rencana aktif tidak tersentuh',
        (select status::text from public.rencana_melaut where id = r_a1) = 'terjadwal');
  h := h || tes_muara.cek('audit: perubahan status tercatat tanpa PII',
        exists (select 1 from public.audit_log where tabel = 'rencana_melaut' and rekaman_id = r_late_a::text
                and data_baru ->> 'status' = 'terlambat' and not (data_baru ? 'zona_tujuan') and not (data_baru ? 'kontak_darurat')));

  -- =================== VIEW INPUT FISIKA ===================
  jam0 := date_trunc('hour', now());
  insert into public.ramalan_gelombang (waktu_utc, model, wave_height_m, wave_period_s, wave_direction_deg, swell_wave_height_m, sea_level_raw_m)
    values (jam0 + interval '1 hour', 'meteofrance_wave', 2.0, 12.85, 198, 1.9, 0.50),
           (jam0 + interval '2 hours', 'ecmwf_wam', 1.8, 12.0, 200, null, 0.50)   -- swell null (fallback ECMWF)
    on conflict (waktu_utc) do update set model = excluded.model, wave_height_m = excluded.wave_height_m,
      swell_wave_height_m = excluded.swell_wave_height_m, sea_level_raw_m = excluded.sea_level_raw_m;
  insert into public.pasut_big (waktu_utc, elevasi_msl_m, sumber_file) values (jam0 + interval '1 hour', -1.110, 'uji')
    on conflict (waktu_utc) do update set elevasi_msl_m = excluded.elevasi_msl_m;
  delete from public.pasut_big where waktu_utc = jam0 + interval '2 hours';

  perform tes_muara.sebagai(j_anon);
  select sumber_elevasi, elevasi_muka_laut_m::text, bmkg_override_active
    into v, v2, b from public.v_input_fisika_72h where waktu_utc = jam0 + interval '1 hour';
  h := h || tes_muara.cek('view: elevasi pakai pasut BIG bila ada', v = 'pasut_big' and abs(v2::real + 1.11) < 0.001, v || ' ' || v2);
  h := h || tes_muara.cek('view: flag bmkg_override_active = true saat peringatan tinggi', b);
  select sumber_elevasi, elevasi_muka_laut_m::text into v, v2 from public.v_input_fisika_72h where waktu_utc = jam0 + interval '2 hours';
  h := h || tes_muara.cek('view: fallback Open-Meteo terkoreksi (0,50 - 0,46)',
        v = 'openmeteo_koreksi' and abs(v2::real - 0.04) < 0.001, v || ' ' || v2);
  perform tes_muara.sebagai_postgres();
  h := h || tes_muara.cek('ramalan: baris ECMWF dengan swell NULL tersimpan',
        exists (select 1 from public.ramalan_gelombang where waktu_utc = jam0 + interval '2 hours' and swell_wave_height_m is null));

  raise exception 'MUARA_ROLLBACK';
  exception when others then
    if sqlerrm <> 'MUARA_ROLLBACK' then
      get stacked diagnostics v_ctx = pg_exception_context;
      h := h || ('GAGAL|ERROR TAK TERDUGA (tes berhenti)|' || sqlstate || ' ' || sqlerrm || ' @ ' || left(v_ctx, 300));
    end if;
  end; -- ======== rollback selesai: database kembali seperti semula ========

  insert into _hasil_fase1 (no, status, tes, detail)
  select o::int, split_part(t, '|', 1), split_part(t, '|', 2), substr(t, length(split_part(t, '|', 1)) + length(split_part(t, '|', 2)) + 3)
  from unnest(h) with ordinality as u(t, o);

  insert into _hasil_fase1 (no, status, tes, detail)
  select 0, case when bool_and(status = 'LULUS') then 'LULUS' else 'GAGAL' end,
         format('RINGKASAN: %s/%s lulus', count(*) filter (where status = 'LULUS'), count(*)), ''
  from _hasil_fase1;
end $tes$;

select no, status, tes, left(detail, 160) as detail from _hasil_fase1 order by no;