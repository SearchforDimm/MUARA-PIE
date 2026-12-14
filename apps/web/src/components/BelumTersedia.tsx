import Link from 'next/link';

export function AkunBelumAktif() {
  return (
    <section className="mx-auto max-w-xl space-y-3 rounded-2xl border-2 border-garis bg-white p-6">
      <h1 className="font-display text-[2rem] font-bold leading-tight">Fitur akun belum aktif di server ini</h1>
      <p>
        Pencatatan melaut, dashboard kelompok, dan panel admin membutuhkan database Supabase. Isi variabel di <code>apps/web/.env.local</code>{' '}
        (lihat <code>.env.example</code>), lalu muat ulang.
      </p>
      <p>Kondisi plawangan, peta, dan halaman bukti tetap bisa dipakai tanpa akun.</p>
      <Link href="/" className="tombol">
        Lihat kondisi plawangan
      </Link>
    </section>
  );
}
