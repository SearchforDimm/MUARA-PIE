'use client';
import { useFormStatus } from 'react-dom';
import type { StatusAksi } from '@/lib/aksi';

export function TombolKirim({ children, className = 'tombol', menunggu = 'Menyimpan…' }: { children: React.ReactNode; className?: string; menunggu?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-disabled={pending}>
      {pending ? menunggu : children}
    </button>
  );
}

export function PesanAksi({ status }: { status: StatusAksi }) {
  if (!status.pesan) return null;
  return (
    <p
      role={status.ok ? 'status' : 'alert'}
      className={`rounded-xl border-2 px-4 py-3 font-semibold ${status.ok ? 'border-t1 bg-[#e6f5ef]' : 'border-t4 bg-[#fbe9e5] text-[#8a2a16]'}`}
    >
      {status.pesan}
    </p>
  );
}
