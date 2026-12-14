import Link from 'next/link';

export default function TidakDitemukan() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-[2.6rem] font-bold leading-none">Halaman tidak ditemukan</h1>
      <p>Alamat ini tidak ada di MUARA.</p>
      <Link href="/" className="tombol">
        Lihat kondisi plawangan
      </Link>
    </div>
  );
}
