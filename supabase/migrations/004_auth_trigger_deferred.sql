-- =============================================================================
-- MUARA-PIE · 004_auth_trigger_deferred.sql
-- Perbaikan kompatibilitas GoTrue (Supabase Auth) untuk auth.admin.createUser.
--
-- MASALAH
--   GoTrue membuat user dalam SATU transaksi, tapi dua langkah:
--     1) INSERT INTO auth.users (...)            -> raw_app_meta_data belum berisi role
--     2) UPDATE auth.users SET raw_app_meta_data -> role & kelompok_id baru ditulis
--   Trigger AFTER INSERT biasa (003) langsung menolak di langkah 1, sehingga
--   semua createUser gagal: "Database error creating new user".
--
-- SOLUSI
--   Jadikan trigger pembuat profil sebagai CONSTRAINT TRIGGER yang
--   DEFERRABLE INITIALLY DEFERRED: ia baru dijalankan saat COMMIT, ketika
--   langkah 1 dan 2 sudah selesai.
--
--   Jebakan penting: pada trigger yang ditunda, NEW = versi baris saat INSERT
--   (belum ada role). Maka fungsi membaca ULANG baris terkini dari auth.users.
--
-- JAMINAN KEAMANAN TETAP SAMA
--   * Akun tanpa app_metadata.role tetap DITOLAK: exception saat COMMIT
--     membatalkan seluruh transaksi GoTrue -> user tidak pernah tercipta.
--   * role tetap hanya bisa ditulis lewat secret key (app_metadata).
--   * Tidak ada perubahan pada RLS/GRANT.
-- =============================================================================

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_user     auth.users;
  v_role     public.peran_pengguna;
  v_kelompok uuid;
  v_hp       text;
  v_nama     text;
begin
  -- Baca versi TERKINI (setelah GoTrue menulis app_metadata), bukan NEW.
  select * into v_user from auth.users where id = new.id;
  if v_user.id is null then
    return null; -- user sudah dihapus lagi dalam transaksi yang sama
  end if;

  v_role := nullif(v_user.raw_app_meta_data ->> 'role', '')::public.peran_pengguna;
  if v_role is null then
    raise exception 'MUARA: akun wajib punya app_metadata.role (buat lewat server/aktivasi)';
  end if;

  v_kelompok := nullif(v_user.raw_app_meta_data ->> 'kelompok_id', '')::uuid;
  v_nama := coalesce(nullif(btrim(v_user.raw_user_meta_data ->> 'nama_panggilan'), ''),
                     split_part(v_user.email, '@', 1));
  if v_role <> 'admin' then
    v_hp := public.normalisasi_no_hp(coalesce(v_user.raw_app_meta_data ->> 'no_hp',
                                              split_part(v_user.email, '@', 1)));
  end if;

  insert into public.profiles (id, role, kelompok_id, nama_panggilan, no_hp_normalized)
  values (v_user.id, v_role, v_kelompok, left(v_nama, 40), v_hp)
  on conflict (id) do nothing;
  return null;
end $$;

drop trigger if exists on_auth_user_created on auth.users;

create constraint trigger on_auth_user_created
  after insert on auth.users
  deferrable initially deferred
  for each row execute function private.handle_new_user();

-- Catatan: trigger sinkronisasi on_auth_user_app_metadata_updated (003) TIDAK
-- diubah. Saat langkah 2 GoTrue, profil belum ada -> UPDATE-nya tidak
-- menyentuh baris apa pun (aman). Profil dibuat oleh trigger di atas saat COMMIT.

revoke all on function private.handle_new_user() from public;

-- Pastikan jadwal maintenance terdaftar (idempoten; cron.schedule menimpa job
-- bernama sama). Berguna jika 003 dijalankan saat pg_cron belum aktif.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('muara-maintenance', '*/10 * * * *', 'select public.muara_maintenance()');
  else
    raise notice 'pg_cron tidak tersedia: jadwal maintenance dilewati';
  end if;
end $$;