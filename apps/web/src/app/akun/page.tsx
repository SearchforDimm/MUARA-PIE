import type { Metadata } from 'next';
import Link from 'next/link';
import { AkunBelumAktif } from '@/components/BelumTersedia';
import { Ikon } from '@/components/Ikon';
import { ambilSesi, halamanAwal } from '@/lib/auth';
import { adaSupabase } from '@/lib/env';
import { tampilHp } from '@/lib/format';
import { keluar } from './actions';
import { FormGantiPin, FormNama } from './FormAkun';
import { FormMasuk } from './FormMasuk';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Akun' };

const NAMA_PERAN = { nelayan: 'Nelayan', ketua: 'Ketua kelompok', admin: 'Admin', sar: 'Mitra SAR' } as const;

export default async function HalamanAkun({ searchParams }: PageProps<'/akun'>) {
  if (!adaSupabase()) return <AkunBelumAktif />;
  const sp = await searchParams;
  const sesi = await ambilSesi();

  if (!sesi?.profil) {
    return (
      <div className="mx-auto grid max-w-4xl gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="judul-masuk">
          <h1 id="judul-masuk" className="font-display text-[2.6rem] font-bold leading-none">
            Masuk
          </h1>
          <p className="mt-2 mb-5">Untuk mencatat melaut dan mengelola kelompok. Kondisi plawangan tetap bisa dilihat tanpa akun.</p>
          {sp.pesan === 'nonaktif' && <p className="mb-4 rounded-xl bg-[#fbe9e5] px-4 py-3 font-semibold">Akun ini dinonaktifkan. Hubungi ketua kelompok.</p>}
          <FormMasuk />
          <p className="mt-4 text-[0.95rem] text-redup">Salah PIN 5 kali, nomor terkunci 15 menit. Lupa PIN? Minta kode undangan baru ke ketua kelompok.</p>
        </section>
        <section className="space-y-6">
          <div className="papan pt-4">
            <h2 className="font-display text-[1.7rem] font-bold">Belum punya akun?</h2>
            <p className="mt-1">Nelayan diundang oleh ketua kelompok. Ketua kelompok didaftarkan oleh admin. Masukkan kode undangan yang Anda terima.</p>
            <Link href="/aktivasi" className="tombol tombol-kedua mt-3">
              Aktifkan dengan kode undangan
            </Link>
          </div>
          <div className="papan pt-4">
            <h2 className="font-display text-[1.7rem] font-bold">Data yang kami simpan</h2>
            <p className="mt-1">
              Nama panggilan, nomor HP, kelompok, data perahu, dan catatan melaut. Tidak ada NIK, tidak ada pelacakan GPS. Catatan melaut dihapus
              otomatis setelah 90 hari.{' '}
              <Link href="/privasi" className="tautan">
                Kebijakan privasi
              </Link>
            </p>
          </div>
          <p>
            <Link href="/admin/masuk" className="tautan inline-flex items-center gap-1 text-[0.95rem]">
              <Ikon nama="kunci" width={18} height={18} /> Masuk sebagai admin (email dan 2FA)
            </Link>
          </p>
        </section>
      </div>
    );
  }

  const p = sesi.profil;
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-redup">{NAMA_PERAN[p.role]}</p>
          <h1 className="font-display text-[2.6rem] font-bold leading-none">{p.nama_panggilan}</h1>
          <p className="mt-1">{p.no_hp_normalized ? tampilHp(p.no_hp_normalized) : sesi.email}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={halamanAwal(p.role)} className="tombol">
            {p.role === 'ketua' ? 'Buka dashboard kelompok' : p.role === 'admin' ? 'Buka panel admin' : p.role === 'sar' ? 'Daftar terlambat pulang' : 'Catat melaut'}
          </Link>
          <form action={keluar}>
            <button type="submit" className="tombol tombol-kedua">
              <Ikon nama="keluar" width={20} height={20} /> Keluar
            </button>
          </form>
        </div>
      </header>
      {p.role !== 'admin' && (
        <div className="grid gap-8 md:grid-cols-2">
          <section className="papan pt-4">
            <h2 className="font-display text-[1.7rem] font-bold">Nama</h2>
            <div className="mt-2">
              <FormNama nama={p.nama_panggilan} />
            </div>
          </section>
          <section className="papan pt-4">
            <h2 className="font-display text-[1.7rem] font-bold">Ganti PIN</h2>
            <div className="mt-2">
              <FormGantiPin />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
