-- =============================================================================
-- MUARA-PIE · 003_functions_and_audit.sql
-- Trigger integritas, audit log immutable, RPC, fungsi auth (service_role),
-- dan maintenance (status terlambat + retensi 90 hari).
--
-- Semua fungsi SECURITY DEFINER memakai `set search_path = ''` dan nama
-- skema lengkap, supaya tidak bisa dibajak lewat objek palsu di search_path.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utilitas
-- -----------------------------------------------------------------------------
-- Normalisasi nomor HP Indonesia: 08xx / +628xx / 628xx / 8xx -> 628xx.
-- Versi TypeScript di Fase 4 WAJIB identik (ada tes silang).
create or replace function public.normalisasi_no_hp(p text)
returns text language sql immutable set search_path = '' as $$
  select case
    when d ~ '^628[0-9]{7,11}$' then d
    when d ~ '^08[0-9]{7,11}$'  then '62' || substr(d, 2)
    when d ~ '^8[0-9]{7,11}$'   then '62' || d
    else null
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) s
$$;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger kelompok_updated_at before update on public.kelompok
  for each row execute function private.set_updated_at();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger perahu_updated_at before update on public.perahu
  for each row execute function private.set_updated_at();
create trigger rencana_updated_at before update on public.rencana_melaut
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- AUDIT LOG
-- -----------------------------------------------------------------------------
create or replace function private.tulis_audit(
  p_aksi text, p_tabel text, p_rekaman_id text,
  p_data_lama jsonb, p_data_baru jsonb, p_alasan text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (aktor_id, aktor_peran, aksi, tabel, rekaman_id, data_lama, data_baru, alasan)
  values (auth.uid(), nullif(private.peran(), ''), p_aksi, p_tabel, p_rekaman_id,
          p_data_lama, p_data_baru, p_alasan);
end $$;

-- Trigger audit generik.
--   TG_ARGV[0] = 'kecuali' -> catat semua kolom KECUALI daftar berikutnya (buang PII)
--   TG_ARGV[0] = 'hanya'   -> catat HANYA kolom berikutnya
create or replace function private.audit_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_mode  text   := coalesce(TG_ARGV[0], 'kecuali');
  v_kolom text[] := coalesce(TG_ARGV[1:], '{}');
  v_lama  jsonb;
  v_baru  jsonb;
  v_id    text;
  k       text;
begin
  if TG_OP in ('UPDATE', 'DELETE') then v_lama := to_jsonb(old); end if;
  if TG_OP in ('UPDATE', 'INSERT') then v_baru := to_jsonb(new); end if;

  if v_mode = 'hanya' then
    select jsonb_object_agg(key, value) into v_lama from jsonb_each(v_lama) where key = any (v_kolom);
    select jsonb_object_agg(key, value) into v_baru from jsonb_each(v_baru) where key = any (v_kolom);
  else
    foreach k in array v_kolom loop
      v_lama := v_lama - k;
      v_baru := v_baru - k;
    end loop;
  end if;

  -- UPDATE yang hanya menyentuh kolom PII/updated_at tidak perlu dicatat
  if TG_OP = 'UPDATE' and (v_lama - 'updated_at') is not distinct from (v_baru - 'updated_at') then
    return null;
  end if;

  v_id := coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id');
  perform private.tulis_audit(lower(TG_TABLE_NAME || '.' || TG_OP), TG_TABLE_NAME, v_id, v_lama, v_baru);
  return null;
end $$;

create trigger audit_kelompok after insert or update or delete on public.kelompok
  for each row execute function private.audit_trigger('kecuali');
create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function private.audit_trigger('kecuali', 'nama_panggilan', 'no_hp_normalized');
create trigger audit_undangan after insert or update or delete on public.undangan
  for each row execute function private.audit_trigger('kecuali', 'kode_hash', 'no_hp_target', 'catatan');
create trigger audit_bmkg after insert or update or delete on public.peringatan_bmkg
  for each row execute function private.audit_trigger('kecuali');
-- Rencana melaut: hanya perubahan status (tanpa zona/kontak/awak) -> jejak SAR tanpa PII
create trigger audit_rencana_status after update of status on public.rencana_melaut
  for each row execute function private.audit_trigger('hanya', 'id', 'status', 'kelompok_id', 'perkiraan_pulang');

-- Immutable: tolak UPDATE / DELETE / TRUNCATE di audit_log, untuk SIAPA PUN
-- (termasuk service_role & postgres lewat API/SQL biasa).
create or replace function private.tolak_ubah_audit()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log bersifat immutable: % ditolak', TG_OP
    using errcode = 'insufficient_privilege';
end $$;

create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function private.tolak_ubah_audit();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.tolak_ubah_audit();

-- -----------------------------------------------------------------------------
-- SKENARIO: append-only
-- -----------------------------------------------------------------------------
-- Satu-satunya UPDATE yang diizinkan: menonaktifkan versi lama (aktif true->false)
-- tanpa mengubah kolom lain. DELETE/TRUNCATE selalu ditolak.
create or replace function private.jaga_skenario_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'UPDATE' then
    if old.aktif and not new.aktif
       and new.versi = old.versi and new.parameter = old.parameter
       and new.alasan = old.alasan and new.dibuat_oleh is not distinct from old.dibuat_oleh
       and new.created_at = old.created_at then
      return new;
    end if;
  end if;
  raise exception 'skenario_versi bersifat append-only: % ditolak (buat versi baru)', TG_OP
    using errcode = 'insufficient_privilege';
end $$;

create trigger skenario_append_only before update or delete on public.skenario_versi
  for each row execute function private.jaga_skenario_append_only();
create trigger skenario_no_truncate before truncate on public.skenario_versi
  for each statement execute function private.jaga_skenario_append_only();

-- RPC: satu-satunya jalan membuat versi skenario baru.
create or replace function public.buat_skenario_versi(p_parameter jsonb, p_alasan text)
returns public.skenario_versi
language plpgsql security definer set search_path = '' as $$
declare
  v_lama  public.skenario_versi;
  v_baru  public.skenario_versi;
  v_versi integer;
begin
  if not private.admin_aal2() then
    raise exception 'Hanya admin dengan 2FA (aal2) yang boleh membuat versi skenario'
      using errcode = 'insufficient_privilege';
  end if;

  if p_alasan is null or char_length(btrim(p_alasan)) < 10 then
    raise exception 'Alasan wajib diisi minimal 10 karakter' using errcode = 'check_violation';
  end if;

  -- Validasi struktur minimal yang dibutuhkan Mesin Fisika
  if jsonb_typeof(p_parameter) <> 'object'
     or jsonb_typeof(p_parameter -> 'kedalaman_celah_m') <> 'array'
     or jsonb_typeof(p_parameter -> 'gamma') <> 'array'
     or jsonb_array_length(p_parameter -> 'kedalaman_celah_m') = 0
     or jsonb_array_length(p_parameter -> 'gamma') = 0
     or exists (select 1 from jsonb_array_elements(p_parameter -> 'kedalaman_celah_m') e
                where jsonb_typeof(e) <> 'number' or e::numeric not between 0.5 and 10)
     or exists (select 1 from jsonb_array_elements(p_parameter -> 'gamma') e
                where jsonb_typeof(e) <> 'number' or e::numeric not between 0.3 and 1.5) then
    raise exception 'Parameter tidak valid: kedalaman_celah_m (0,5–10 m) dan gamma (0,3–1,5) wajib array angka'
      using errcode = 'check_violation';
  end if;

  -- Serialisasi: dua admin menyimpan bersamaan tidak boleh menghasilkan versi kembar
  perform pg_advisory_xact_lock(hashtext('public.skenario_versi'));

  select * into v_lama from public.skenario_versi where aktif;
  select coalesce(max(versi), 0) + 1 into v_versi from public.skenario_versi;

  if v_lama.versi is not null then
    update public.skenario_versi set aktif = false where versi = v_lama.versi;
  end if;

  insert into public.skenario_versi (versi, parameter, alasan, aktif, dibuat_oleh)
  values (v_versi, p_parameter, btrim(p_alasan), true, auth.uid())
  returning * into v_baru;

  perform private.tulis_audit('skenario.buat', 'skenario_versi', v_baru.versi::text,
    case when v_lama.versi is null then null
         else jsonb_build_object('versi', v_lama.versi, 'parameter', v_lama.parameter) end,
    jsonb_build_object('versi', v_baru.versi, 'parameter', v_baru.parameter),
    v_baru.alasan);

  return v_baru;
end $$;

-- -----------------------------------------------------------------------------
-- PROFIL otomatis dari auth.users (akun hanya dibuat server, lihat Fase 4)
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_role     public.peran_pengguna;
  v_kelompok uuid;
  v_hp       text;
  v_nama     text;
begin
  v_role := nullif(new.raw_app_meta_data ->> 'role', '')::public.peran_pengguna;
  if v_role is null then
    -- Menolak akun tanpa peran (mis. dibuat manual dari dashboard tanpa app_metadata)
    raise exception 'MUARA: akun wajib punya app_metadata.role (buat lewat server/aktivasi)';
  end if;

  v_kelompok := nullif(new.raw_app_meta_data ->> 'kelompok_id', '')::uuid;
  v_nama := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nama_panggilan'), ''),
                     split_part(new.email, '@', 1));
  if v_role <> 'admin' then
    -- Email sintetis: 628xxxx@nelayan.muara.internal -> no HP dari local-part
    v_hp := public.normalisasi_no_hp(coalesce(new.raw_app_meta_data ->> 'no_hp',
                                              split_part(new.email, '@', 1)));
  end if;

  insert into public.profiles (id, role, kelompok_id, nama_panggilan, no_hp_normalized)
  values (new.id, v_role, v_kelompok, left(v_nama, 40), v_hp);
  return new;
end $$;

-- Sinkronisasi saat server mengubah app_metadata (ganti peran/kelompok).
create or replace function private.sync_app_metadata()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_role     public.peran_pengguna := nullif(new.raw_app_meta_data ->> 'role', '')::public.peran_pengguna;
  v_kelompok uuid := nullif(new.raw_app_meta_data ->> 'kelompok_id', '')::uuid;
begin
  if v_role is not null then
    update public.profiles
       set role = v_role, kelompok_id = v_kelompok
     where id = new.id
       and (role is distinct from v_role or kelompok_id is distinct from v_kelompok);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();
create trigger on_auth_user_app_metadata_updated after update of raw_app_meta_data on auth.users
  for each row execute function private.sync_app_metadata();

-- -----------------------------------------------------------------------------
-- PERAHU & RENCANA: integritas yang tidak bisa dipalsukan klien
-- -----------------------------------------------------------------------------
create or replace function private.perahu_sebelum_simpan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kelompok uuid;
begin
  if TG_OP = 'UPDATE' and new.pemilik_id <> old.pemilik_id then
    raise exception 'Pemilik perahu tidak boleh dipindah' using errcode = 'check_violation';
  end if;

  select p.kelompok_id into v_kelompok
  from public.profiles p
  where p.id = new.pemilik_id and p.role in ('nelayan', 'ketua') and p.aktif;
  if v_kelompok is null then
    raise exception 'Pemilik perahu harus nelayan/ketua aktif' using errcode = 'check_violation';
  end if;

  new.kelompok_id := v_kelompok;                         -- abaikan nilai kiriman klien
  if TG_OP = 'INSERT' then
    new.dicatat_oleh := coalesce(auth.uid(), new.dicatat_oleh, new.pemilik_id);
  else
    new.dicatat_oleh := old.dicatat_oleh;
    new.created_at   := old.created_at;
  end if;
  return new;
end $$;

create trigger perahu_integritas before insert or update on public.perahu
  for each row execute function private.perahu_sebelum_simpan();

-- Transisi status yang sah:
--   terjadwal -> di_laut | pulang      (pulang = batal berangkat / sudah kembali)
--   di_laut   -> pulang  | terlambat*  (* hanya sistem)
--   terlambat -> pulang  | di_laut     (di_laut hanya jika perkiraan_pulang diperpanjang ke masa depan)
--   pulang    -> (final)
create or replace function private.rencana_sebelum_simpan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kelompok uuid;
  -- "sistem" = service_role (pipeline/server) atau tanpa JWT (pg_cron)
  v_oleh_sistem boolean := coalesce(auth.jwt() ->> 'role', '') not in ('authenticated', 'anon');
begin
  select p.kelompok_id into v_kelompok
  from public.profiles p
  where p.id = new.nelayan_id and p.role in ('nelayan', 'ketua') and p.aktif;
  if v_kelompok is null then
    raise exception 'Rencana melaut harus milik nelayan/ketua aktif' using errcode = 'check_violation';
  end if;

  if new.perahu_id is not null and not exists (
       select 1 from public.perahu pr where pr.id = new.perahu_id and pr.pemilik_id = new.nelayan_id) then
    raise exception 'Perahu bukan milik nelayan ini' using errcode = 'check_violation';
  end if;

  new.kelompok_id := v_kelompok;

  if TG_OP = 'INSERT' then
    new.dicatat_oleh := coalesce(auth.uid(), new.dicatat_oleh, new.nelayan_id);
    if not v_oleh_sistem and new.status not in ('terjadwal', 'di_laut') then
      raise exception 'Rencana baru harus berstatus terjadwal atau di_laut' using errcode = 'check_violation';
    end if;
  else
    if new.nelayan_id <> old.nelayan_id then
      raise exception 'Pemilik rencana tidak boleh dipindah' using errcode = 'check_violation';
    end if;
    new.dicatat_oleh := old.dicatat_oleh;
    new.created_at   := old.created_at;

    if new.status <> old.status then
      if not (
           (old.status = 'terjadwal' and new.status in ('di_laut', 'pulang'))
        or (old.status = 'di_laut'   and new.status = 'pulang')
        or (old.status = 'terlambat' and new.status = 'pulang')
        or (old.status = 'terlambat' and new.status = 'di_laut' and new.perkiraan_pulang > now())
        or (v_oleh_sistem and new.status = 'terlambat' and old.status in ('terjadwal', 'di_laut'))
        or (v_oleh_sistem and old.status = 'terjadwal' and new.status = 'di_laut')
      ) then
        raise exception 'Transisi status % -> % tidak diizinkan', old.status, new.status
          using errcode = 'check_violation';
      end if;
    end if;
  end if;

  if new.status = 'pulang' and new.pulang_at is null then
    new.pulang_at := now();
  end if;
  return new;
end $$;

create trigger rencana_integritas before insert or update on public.rencana_melaut
  for each row execute function private.rencana_sebelum_simpan();

-- Peringatan BMKG: dibuat_oleh / dicabut_oleh diisi server, tidak bisa dipalsukan
create or replace function private.bmkg_sebelum_simpan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    new.dibuat_oleh := auth.uid();
  elsif new.dicabut_at is distinct from old.dicabut_at then
    new.dicabut_oleh := case when new.dicabut_at is null then null else auth.uid() end;
  end if;
  return new;
end $$;

create trigger bmkg_integritas before insert or update on public.peringatan_bmkg
  for each row execute function private.bmkg_sebelum_simpan();

-- -----------------------------------------------------------------------------
-- UNDANGAN
-- -----------------------------------------------------------------------------
create or replace function private.hash_kode(p_kode text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(p_kode, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;

-- Membuat undangan. Aturan kewenangan:
--   ketua      -> hanya target 'nelayan' di kelompoknya sendiri
--   admin aal2 -> hanya target 'ketua' (kelompok wajib) atau 'sar'
-- Kode (8 karakter, alfabet tanpa 0/O/1/I) dikembalikan SEKALI; DB hanya simpan hash.
create or replace function public.buat_undangan(
  p_target_role public.peran_pengguna,
  p_no_hp       text,
  p_kelompok_id uuid    default null,
  p_berlaku_jam integer default 72,
  p_catatan     text    default null
) returns table (undangan_id uuid, kode text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_peran    text := private.peran();
  v_kelompok uuid;
  v_hp       text := public.normalisasi_no_hp(p_no_hp);
  v_alfabet  constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 karakter
  v_bytes    bytea;
  v_kode     text := '';
  i          integer;
begin
  if auth.uid() is null then
    raise exception 'Harus login' using errcode = 'insufficient_privilege';
  end if;

  if v_peran = 'ketua' and p_target_role = 'nelayan' then
    v_kelompok := private.kelompok();
    if p_kelompok_id is not null and p_kelompok_id <> v_kelompok then
      raise exception 'Ketua hanya boleh mengundang ke kelompoknya sendiri' using errcode = 'insufficient_privilege';
    end if;
  elsif private.admin_aal2() and p_target_role in ('ketua', 'sar') then
    v_kelompok := case when p_target_role = 'ketua' then p_kelompok_id end;
    if p_target_role = 'ketua' and v_kelompok is null then
      raise exception 'Undangan ketua wajib menyebut kelompok' using errcode = 'check_violation';
    end if;
  else
    raise exception 'Peran % tidak berwenang membuat undangan %', nullif(v_peran, ''), p_target_role
      using errcode = 'insufficient_privilege';
  end if;

  if v_hp is null then
    raise exception 'Nomor HP tidak valid' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.profiles where no_hp_normalized = v_hp) then
    raise exception 'Nomor HP sudah terdaftar' using errcode = 'unique_violation';
  end if;
  if p_berlaku_jam is null or p_berlaku_jam not between 1 and 336 then
    raise exception 'Masa berlaku 1–336 jam' using errcode = 'check_violation';
  end if;

  v_bytes := extensions.gen_random_bytes(8);
  for i in 0..7 loop
    v_kode := v_kode || substr(v_alfabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    if i = 3 then v_kode := v_kode || '-'; end if;
  end loop;

  -- Cabut undangan lama yang belum dipakai untuk nomor yang sama
  update public.undangan u set revoked_at = now()
   where u.no_hp_target = v_hp and u.used_at is null and u.revoked_at is null;

  return query
  insert into public.undangan (kode_hash, target_role, kelompok_id, no_hp_target, catatan, dibuat_oleh, expires_at)
  values (private.hash_kode(v_kode), p_target_role, v_kelompok, v_hp, nullif(btrim(p_catatan), ''),
          auth.uid(), now() + make_interval(hours => p_berlaku_jam))
  returning undangan.id, v_kode, undangan.expires_at;
end $$;

-- Aktivasi 2 langkah (dipanggil route /api/auth/aktivasi dengan secret key):
--  1) klaim_undangan     -> validasi + kunci (used_at diisi)
--  2a) selesaikan_undangan(user_id) jika createUser sukses
--  2b) batalkan_klaim_undangan       jika createUser gagal
-- Pesan galat sengaja generik: tidak membocorkan apakah kode/HP/expired yang salah.
create or replace function public.klaim_undangan(p_kode text, p_no_hp text)
returns table (undangan_id uuid, target_role public.peran_pengguna, kelompok_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_row public.undangan;
begin
  select * into v_row
  from public.undangan u
  where u.kode_hash = private.hash_kode(p_kode)
    and u.no_hp_target = public.normalisasi_no_hp(p_no_hp)
    and u.used_at is null and u.revoked_at is null and u.expires_at > now()
  for update;

  if v_row.id is null then
    raise exception 'UNDANGAN_TIDAK_VALID' using errcode = 'P0001';
  end if;

  update public.undangan set used_at = now() where id = v_row.id;
  return query select v_row.id, v_row.target_role, v_row.kelompok_id;
end $$;

create or replace function public.selesaikan_undangan(p_undangan_id uuid, p_user_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.undangan set used_by = p_user_id
  where id = p_undangan_id and used_at is not null and used_by is null;
$$;

create or replace function public.batalkan_klaim_undangan(p_undangan_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.undangan set used_at = null
  where id = p_undangan_id and used_by is null;
$$;

-- -----------------------------------------------------------------------------
-- BRUTE-FORCE PIN: 5x gagal -> kunci 15 menit (service_role saja)
-- Kunci per NOMOR HP, juga untuk nomor yang tidak terdaftar (anti-enumerasi).
-- -----------------------------------------------------------------------------
create or replace function public.cek_kunci_login(p_no_hp text)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select la.terkunci_sampai
  from public.login_attempts la
  where la.no_hp_normalized = public.normalisasi_no_hp(p_no_hp)
    and la.terkunci_sampai > now()
$$;

create or replace function public.catat_login_gagal(p_no_hp text)
returns table (gagal_berturut integer, terkunci_sampai timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_hp text := public.normalisasi_no_hp(p_no_hp);
begin
  if v_hp is null then
    return; -- format salah: ditolak validasi zod sebelum sampai sini
  end if;

  insert into public.login_attempts as la (no_hp_normalized, gagal_berturut, terakhir_gagal_at, updated_at)
  values (v_hp, 1, now(), now())
  on conflict (no_hp_normalized) do update set
    gagal_berturut = case
      -- kunci sudah lewat ATAU kegagalan terakhir > 15 menit lalu -> mulai hitung ulang
      when (la.terkunci_sampai is not null and la.terkunci_sampai <= now())
        or la.terakhir_gagal_at < now() - interval '15 minutes' then 1
      else la.gagal_berturut + 1
    end,
    terkunci_sampai = case
      when la.terkunci_sampai is not null and la.terkunci_sampai <= now() then null
      else la.terkunci_sampai
    end,
    terakhir_gagal_at = now(),
    updated_at = now();

  update public.login_attempts la
     set terkunci_sampai = now() + interval '15 minutes'
   where la.no_hp_normalized = v_hp and la.gagal_berturut >= 5 and la.terkunci_sampai is null;

  return query
  select la.gagal_berturut, la.terkunci_sampai from public.login_attempts la where la.no_hp_normalized = v_hp;
end $$;

create or replace function public.reset_login_gagal(p_no_hp text)
returns void language sql security definer set search_path = '' as $$
  delete from public.login_attempts where no_hp_normalized = public.normalisasi_no_hp(p_no_hp);
$$;

-- -----------------------------------------------------------------------------
-- MAINTENANCE: status terlambat + retensi (UU PDP)
-- Dijalankan pg_cron tiap 10 menit (bukan harian: keterlambatan harus cepat
-- ketahuan) dan juga dipanggil pipeline per jam sebagai cadangan. Idempoten.
-- -----------------------------------------------------------------------------
create or replace function public.muara_maintenance()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_berangkat  integer;
  v_terlambat  integer;
  v_hapus      integer;
  v_undangan   integer;
  v_login      integer;
  v_hasil      jsonb;
begin
  -- 1) terjadwal yang jam berangkatnya sudah lewat dianggap sudah di laut
  update public.rencana_melaut set status = 'di_laut'
   where status = 'terjadwal' and jam_berangkat <= now() and perkiraan_pulang > now();
  get diagnostics v_berangkat = row_count;

  -- 2) belum pulang & melewati perkiraan pulang -> terlambat
  update public.rencana_melaut set status = 'terlambat'
   where status in ('terjadwal', 'di_laut') and perkiraan_pulang < now();
  get diagnostics v_terlambat = row_count;

  -- 3) retensi 90 hari rencana melaut
  delete from public.rencana_melaut
   where greatest(created_at, perkiraan_pulang) < now() - interval '90 days';
  get diagnostics v_hapus = row_count;

  -- 4) undangan kedaluwarsa/terpakai > 30 hari (berisi no HP) dihapus
  delete from public.undangan
   where coalesce(used_at, revoked_at, expires_at) < now() - interval '30 days';
  get diagnostics v_undangan = row_count;

  -- 5) catatan login gagal yang basi
  delete from public.login_attempts
   where coalesce(terkunci_sampai, terakhir_gagal_at, updated_at) < now() - interval '1 day';
  get diagnostics v_login = row_count;

  v_hasil := jsonb_build_object(
    'jadi_di_laut', v_berangkat, 'jadi_terlambat', v_terlambat,
    'rencana_dihapus_retensi', v_hapus, 'undangan_dihapus', v_undangan,
    'login_attempts_dihapus', v_login, 'waktu', now());

  -- Audit hanya jika ada perubahan (tanpa PII: hanya jumlah)
  if v_berangkat + v_terlambat + v_hapus + v_undangan > 0 then
    perform private.tulis_audit('maintenance.jalan', null, null, null, v_hasil, 'Retensi 90 hari & status otomatis');
  end if;
  return v_hasil;
end $$;

-- -----------------------------------------------------------------------------
-- HAK EKSEKUSI FUNGSI (Postgres default: EXECUTE untuk PUBLIC -> dicabut)
-- -----------------------------------------------------------------------------
revoke all on function public.normalisasi_no_hp(text)                        from public, anon, authenticated;
revoke all on function public.buat_skenario_versi(jsonb, text)                from public, anon, authenticated;
revoke all on function public.buat_undangan(public.peran_pengguna, text, uuid, integer, text) from public, anon, authenticated;
revoke all on function public.klaim_undangan(text, text)                      from public, anon, authenticated;
revoke all on function public.selesaikan_undangan(uuid, uuid)                 from public, anon, authenticated;
revoke all on function public.batalkan_klaim_undangan(uuid)                   from public, anon, authenticated;
revoke all on function public.cek_kunci_login(text)                           from public, anon, authenticated;
revoke all on function public.catat_login_gagal(text)                         from public, anon, authenticated;
revoke all on function public.reset_login_gagal(text)                         from public, anon, authenticated;
revoke all on function public.muara_maintenance()                             from public, anon, authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.peran(), private.kelompok(), private.admin_aal2()
  to anon, authenticated, service_role;

-- Pengguna login: RPC yang memeriksa kewenangan di dalamnya
grant execute on function public.buat_skenario_versi(jsonb, text) to authenticated;
grant execute on function public.buat_undangan(public.peran_pengguna, text, uuid, integer, text) to authenticated;

-- Server saja (secret key)
grant execute on function public.normalisasi_no_hp(text),
                          public.klaim_undangan(text, text),
                          public.selesaikan_undangan(uuid, uuid),
                          public.batalkan_klaim_undangan(uuid),
                          public.cek_kunci_login(text),
                          public.catat_login_gagal(text),
                          public.reset_login_gagal(text),
                          public.muara_maintenance()
  to service_role;

-- -----------------------------------------------------------------------------
-- pg_cron: maintenance tiap 10 menit (dilewati otomatis jika ekstensi tidak ada,
-- mis. di Postgres lokal untuk pengujian)
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('muara-maintenance', '*/10 * * * *', 'select public.muara_maintenance()');
  else
    raise notice 'pg_cron tidak tersedia: jadwal maintenance dilewati (pipeline per jam tetap memanggilnya)';
  end if;
end $$;
