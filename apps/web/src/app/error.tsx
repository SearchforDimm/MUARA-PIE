'use client';
import Link from 'next/link';

export default function Galat({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-[2.6rem] font-bold leading-none">Halaman gagal dimuat</h1>
      <p>Ada masalah saat menyiapkan halaman ini. Coba muat ulang. Kalau tetap gagal, pantau halaman resmi BMKG Maritim.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="tombol" onClick={reset}>
          Muat ulang
        </button>
        <Link href="/bukti" className="tombol tombol-kedua">
          Ke halaman Bukti
        </Link>
      </div>
    </div>
  );
}
