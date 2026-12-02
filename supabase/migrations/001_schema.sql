-- =============================================================================
-- MUARA-PIE · 001_schema.sql
-- Tipe, tabel, indeks, dan view. TIDAK ada policy di sini (lihat 002) dan
-- tidak ada logika trigger/RPC (lihat 003).
--
-- Konvensi:
--   * Semua waktu = timestamptz, disimpan UTC. Konversi ke WIB hanya di UI/view.
--   * Muka laut & pasut memakai datum MSL BIG (meter).
--   * Nama kolom Bahasa Indonesia, kecuali kolom gelombang yang mengikuti
--     nama variabel Open-Meteo (wave_height, swell_wave_period, dst.) supaya
--     rekan Mesin Fisika bisa mencocokkan langsung dengan dokumentasi API.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- Skema privat: fungsi helper RLS & trigger. TIDAK diekspos lewat Data API
-- (Data API hanya mengekspos skema "public").
create schema if not exists private;

-- -----------------------------------------------------------------------------
-- Tipe enum
-- -----------------------------------------------------------------------------
create type public.peran_pengguna as enum ('nelayan', 'ketua', 'admin', 'sar');

create type public.status_rencana as enum ('terjadwal', 'di_laut', 'pulang', 'terlambat');

create type public.status_pipeline as enum ('success', 'fallback_ecmwf', 'failed');

create type public.model_gelombang as enum ('meteofrance_wave', 'ecmwf_wam');

create type public.kelas_perahu as enum ('jukung', 'sekoci', 'payang', 'lainnya');

-- Urutan enum PENTING: dipakai untuk perbandingan (kategori >= 'tinggi').
-- Mengikuti kategori tinggi gelombang BMKG.
create type public.kategori_gelombang_bmkg as enum (
  'tenang',          -- 0,1–0,5 m
  'rendah',          -- 0,5–1,25 m
  'sedang',          -- 1,25–2,5 m  -> banner saja
  'tinggi',          -- 2,5–4,0 m   -> override: semua jam "paling berbahaya"
  'sangat_tinggi',   -- 4,0–6,0 m
  'ekstrem',         -- 6,0–9,0 m
  'sangat_ekstrem'   -- > 9,0 m
);

-- -----------------------------------------------------------------------------
-- Pengguna & organisasi
-- -----------------------------------------------------------------------------
create table public.kelompok (
  id              uuid primary key default gen_random_uuid(),
  nama            text not null check (char_length(btrim(nama)) between 3 and 80),
  desa            text not null check (char_length(btrim(desa)) between 2 and 60),
  kecamatan       text not null default 'Puger',
  kabupaten       text not null default 'Jember',
  nama_pos_sar    text,
  kontak_pos_sar  text check (kontak_pos_sar ~ '^[0-9+ ()-]{3,20}$'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
comment on table public.kelompok is 'KUB / kelompok nelayan beserta kontak Pos SAR terdekat.';

-- 1:1 dengan auth.users. Baris dibuat OTOMATIS oleh trigger di auth.users (003),
-- bukan oleh klien. role & kelompok_id di sini adalah salinan dari
-- auth.users.raw_app_meta_data (sumber kebenaran untuk RLS ada di JWT).
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  role              public.peran_pengguna not null,
  kelompok_id       uuid references public.kelompok (id) on delete restrict,
  nama_panggilan    text not null check (char_length(btrim(nama_panggilan)) between 1 and 40),
  no_hp_normalized  text unique check (no_hp_normalized ~ '^628[0-9]{7,11}$'),
  aktif             boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- nelayan & ketua wajib punya kelompok
  constraint profiles_kelompok_wajib
    check (role not in ('nelayan', 'ketua') or kelompok_id is not null),
  -- semua peran kecuali admin login via nomor HP
  constraint profiles_hp_wajib
    check (role = 'admin' or no_hp_normalized is not null)
);
create index profiles_kelompok_idx on public.profiles (kelompok_id);
comment on table public.profiles is
  'Data minimal pengguna (UU PDP): TANPA NIK/KTP/KK, TANPA GPS, TANPA nama awak.';

-- Undangan aktivasi. Kode TIDAK disimpan; yang disimpan hanya hash SHA-256-nya.
-- Kode ditampilkan sekali saat dibuat, lalu pembuat menyerahkannya ke penerima.
create table public.undangan (
  id             uuid primary key default gen_random_uuid(),
  kode_hash      text not null unique check (kode_hash ~ '^[0-9a-f]{64}$'),
  target_role    public.peran_pengguna not null check (target_role in ('nelayan', 'ketua', 'sar')),
  kelompok_id    uuid references public.kelompok (id) on delete cascade,
  no_hp_target   text not null check (no_hp_target ~ '^628[0-9]{7,11}$'),
  catatan        text check (char_length(catatan) <= 120),
  dibuat_oleh    uuid not null references auth.users (id) on delete cascade,
  expires_at     timestamptz not null default now() + interval '72 hours',
  used_at        timestamptz,
  used_by        uuid references auth.users (id) on delete set null,
  revoked_at     timestamptz,
  created_at     timestamptz not null default now(),
  constraint undangan_kelompok_wajib
    check (target_role = 'sar' or kelompok_id is not null),
  constraint undangan_expiry_wajar
    check (expires_at > created_at and expires_at <= created_at + interval '14 days')
);
create index undangan_kelompok_idx on public.undangan (kelompok_id);
create index undangan_dibuat_oleh_idx on public.undangan (dibuat_oleh);

-- Proteksi brute-force PIN. Hanya service_role (lihat 002: tanpa policy & tanpa grant).
create table public.login_attempts (
  no_hp_normalized  text primary key check (no_hp_normalized ~ '^628[0-9]{7,11}$'),
  gagal_berturut    integer not null default 0 check (gagal_berturut >= 0),
  terakhir_gagal_at timestamptz,
  terkunci_sampai   timestamptz,
  updated_at        timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Operasional nelayan
-- -----------------------------------------------------------------------------
-- Foto perahu TIDAK disimpan: AI membaca ukuran, foto langsung dibuang (UU PDP).
create table public.perahu (
  id             uuid primary key default gen_random_uuid(),
  pemilik_id     uuid not null references public.profiles (id) on delete cascade,
  kelompok_id    uuid not null references public.kelompok (id) on delete restrict, -- diisi trigger
  nama           text not null check (char_length(btrim(nama)) between 1 and 40),
  kelas          public.kelas_perahu not null,
  panjang_m      numeric(4,2) not null check (panjang_m between 2 and 30),
  lebar_m        numeric(4,2) not null check (lebar_m between 0.5 and 8),
  tinggi_m       numeric(4,2) check (tinggi_m between 0.3 and 5),
  sumber_ukuran  text not null default 'manual' check (sumber_ukuran in ('manual', 'foto_ai')),
  dicatat_oleh   uuid not null references auth.users (id),                       -- diisi trigger
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index perahu_pemilik_idx on public.perahu (pemilik_id);
create index perahu_kelompok_idx on public.perahu (kelompok_id);

create table public.rencana_melaut (
  id                uuid primary key default gen_random_uuid(),
  nelayan_id        uuid not null references public.profiles (id) on delete cascade,
  kelompok_id       uuid not null references public.kelompok (id) on delete restrict, -- diisi trigger
  perahu_id         uuid references public.perahu (id) on delete set null,
  jumlah_awak       smallint not null check (jumlah_awak between 1 and 30),
  jam_berangkat     timestamptz not null,
  perkiraan_pulang  timestamptz not null,
  zona_tujuan       text not null check (char_length(btrim(zona_tujuan)) between 3 and 60),
  kontak_darurat    text check (kontak_darurat ~ '^628[0-9]{7,11}$'),
  status            public.status_rencana not null default 'terjadwal',
  pulang_at         timestamptz,
  dicatat_oleh      uuid not null references auth.users (id),                   -- diisi trigger
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint rencana_urutan_waktu check (perkiraan_pulang > jam_berangkat),
  constraint rencana_durasi_wajar check (perkiraan_pulang <= jam_berangkat + interval '72 hours')
);
create index rencana_nelayan_idx  on public.rencana_melaut (nelayan_id);
create index rencana_kelompok_idx on public.rencana_melaut (kelompok_id, status);
-- untuk maintenance & query SAR: hanya baris yang belum pulang
create index rencana_aktif_idx on public.rencana_melaut (perkiraan_pulang) where status <> 'pulang';
create index rencana_created_idx on public.rencana_melaut (created_at);
comment on column public.rencana_melaut.zona_tujuan is
  'Zona kasar teks bebas (mis. "sekitar Nusa Barong"). Sengaja BUKAN koordinat GPS.';

-- -----------------------------------------------------------------------------
-- Model / skenario (append-only) & audit (immutable)
-- -----------------------------------------------------------------------------
create table public.skenario_versi (
  versi        integer primary key check (versi >= 1),
  parameter    jsonb not null check (jsonb_typeof(parameter) = 'object'),
  alasan       text not null check (char_length(btrim(alasan)) >= 10),
  aktif        boolean not null default false,
  dibuat_oleh  uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
-- Tepat SATU versi aktif (index unik parsial: hanya baris aktif=true yang diindeks).
create unique index skenario_versi_satu_aktif on public.skenario_versi (aktif) where aktif;

create table public.audit_log (
  id           bigint generated always as identity primary key,
  waktu        timestamptz not null default now(),
  aktor_id     uuid,            -- null = sistem (pg_cron / pipeline)
  aktor_peran  text,
  aksi         text not null,   -- mis. 'skenario.buat', 'bmkg.override', 'retensi.hapus'
  tabel        text,
  rekaman_id   text,
  data_lama    jsonb,
  data_baru    jsonb,
  alasan       text
);
create index audit_log_waktu_idx on public.audit_log (waktu desc);
comment on table public.audit_log is
  'Immutable (trigger menolak UPDATE/DELETE/TRUNCATE). Karena tidak bisa dihapus, '
  'audit_log TIDAK PERNAH berisi PII (nama, no HP, kontak, zona).';

-- -----------------------------------------------------------------------------
-- Data lingkungan (hanya ditulis service_role: pipeline & skrip seed)
-- -----------------------------------------------------------------------------
create table public.pasut_big (
  waktu_utc      timestamptz primary key,
  elevasi_msl_m  numeric(6,3) not null check (elevasi_msl_m between -3 and 3),
  sumber_file    text not null
);
comment on table public.pasut_big is
  'Prediksi pasut BIG SRGI titik -8,38/113,47. Timestamp file = UTC (terverifikasi Fase 0). Datum MSL BIG.';

create table public.pipeline_runs (
  id             bigint generated always as identity primary key,
  mulai_at       timestamptz not null default now(),
  selesai_at     timestamptz,
  status         public.status_pipeline,
  model_dipakai  public.model_gelombang,
  baris_upsert   integer check (baris_upsert >= 0),
  durasi_ms      integer check (durasi_ms >= 0),
  pesan_error    text,
  pemicu         text not null default 'github_actions',
  detail         jsonb not null default '{}'::jsonb
);
create index pipeline_runs_mulai_idx on public.pipeline_runs (mulai_at desc);

-- Satu baris per jam (upsert by waktu_utc): ramalan terbaru menimpa yang lama.
create table public.ramalan_gelombang (
  waktu_utc                 timestamptz primary key,
  model                     public.model_gelombang not null,
  wave_height_m             real not null check (wave_height_m between 0 and 30),
  wave_period_s             real check (wave_period_s between 0 and 40),
  wave_direction_deg        real check (wave_direction_deg between 0 and 360),
  -- NULLABLE: ecmwf_wam mengembalikan null/NaN untuk swell, fallback tidak boleh gagal insert
  swell_wave_height_m       real check (swell_wave_height_m between 0 and 30),
  swell_wave_period_s       real check (swell_wave_period_s between 0 and 40),
  swell_wave_direction_deg  real check (swell_wave_direction_deg between 0 and 360),
  sea_level_raw_m           real check (sea_level_raw_m between -5 and 5),
  -- Koreksi datum dihitung DATABASE, bukan aplikasi: tidak mungkin lupa/berbeda.
  -- Open-Meteo rata-rata +0,46 m di atas MSL BIG (analisis tim, 24 Nov 2026).
  sea_level_msl_m           real generated always as (sea_level_raw_m - 0.46) stored,
  pipeline_run_id           bigint references public.pipeline_runs (id) on delete set null,
  diambil_at                timestamptz not null default now()
);

create table public.peringatan_bmkg (
  id              bigint generated always as identity primary key,
  wilayah         text not null check (wilayah in ('perairan_jember', 'samudra_hindia_selatan_jatim')),
  kategori        public.kategori_gelombang_bmkg not null,
  tinggi_min_m    numeric(4,2) check (tinggi_min_m >= 0),
  tinggi_max_m    numeric(4,2) check (tinggi_max_m >= 0),
  berlaku_mulai   timestamptz not null,
  berlaku_sampai  timestamptz not null,
  sumber          text not null default 'manual_admin' check (sumber in ('manual_admin', 'bmkg_api')),
  tautan_sumber   text check (tautan_sumber ~ '^https://'),
  keterangan      text check (char_length(keterangan) <= 280),
  dibuat_oleh     uuid references auth.users (id) on delete set null,
  dicabut_at      timestamptz,
  dicabut_oleh    uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint bmkg_rentang_waktu check (berlaku_sampai > berlaku_mulai),
  constraint bmkg_rentang_tinggi check (tinggi_max_m is null or tinggi_min_m is null or tinggi_max_m >= tinggi_min_m)
);
create index peringatan_bmkg_aktif_idx on public.peringatan_bmkg (berlaku_mulai, berlaku_sampai)
  where dicabut_at is null;

-- -----------------------------------------------------------------------------
-- View (security_invoker: hak akses mengikuti PEMANGGIL, bukan pemilik view,
-- jadi RLS tabel dasar tetap berlaku)
-- -----------------------------------------------------------------------------
create view public.v_bmkg_status with (security_invoker = true) as
with aktif as (
  select *
  from public.peringatan_bmkg p
  where p.dicabut_at is null
    and now() >= p.berlaku_mulai
    and now() <  p.berlaku_sampai
)
select
  coalesce(bool_or(kategori >= 'tinggi'), false)                     as bmkg_override_active,
  coalesce(bool_or(kategori = 'sedang'), false)                       as bmkg_banner_active,
  max(kategori)                                                       as kategori_tertinggi,
  coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'wilayah', wilayah, 'kategori', kategori,
      'tinggi_min_m', tinggi_min_m, 'tinggi_max_m', tinggi_max_m,
      'berlaku_mulai', berlaku_mulai, 'berlaku_sampai', berlaku_sampai,
      'sumber', sumber, 'tautan_sumber', tautan_sumber, 'keterangan', keterangan)
    order by kategori desc) filter (where id is not null), '[]'::jsonb) as peringatan_aktif
from aktif;

-- Input mesin fisika: 72 jam mulai jam berjalan (UTC).
-- Elevasi: prioritas pasut BIG; di luar rentang file -> Open-Meteo terkoreksi.
create view public.v_input_fisika_72h with (security_invoker = true) as
select
  r.waktu_utc,
  (r.waktu_utc at time zone 'Asia/Jakarta')                 as waktu_wib,
  r.model,
  r.wave_height_m,
  r.wave_period_s,
  r.wave_direction_deg,
  r.swell_wave_height_m,
  r.swell_wave_period_s,
  r.swell_wave_direction_deg,
  r.sea_level_raw_m,
  r.sea_level_msl_m,
  p.elevasi_msl_m::real                                     as pasut_big_m,
  coalesce(p.elevasi_msl_m::real, r.sea_level_msl_m)        as elevasi_muka_laut_m,
  case
    when p.waktu_utc is not null        then 'pasut_big'
    when r.sea_level_msl_m is not null  then 'openmeteo_koreksi'
  end                                                       as sumber_elevasi,
  b.bmkg_override_active,
  b.bmkg_banner_active,
  (select s.versi from public.skenario_versi s where s.aktif) as skenario_versi_aktif,
  r.diambil_at
from public.ramalan_gelombang r
left join public.pasut_big p on p.waktu_utc = r.waktu_utc
cross join public.v_bmkg_status b
where r.waktu_utc >= date_trunc('hour', now())
  and r.waktu_utc <  date_trunc('hour', now()) + interval '72 hours'
order by r.waktu_utc;
