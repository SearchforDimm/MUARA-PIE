'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ikon } from './Ikon';

const TAB = [
  { href: '/', label: 'Kondisi', ikon: 'kondisi', cocok: (p: string) => p === '/' || p.startsWith('/jam') },
  { href: '/peta', label: 'Peta', ikon: 'peta', cocok: (p: string) => p.startsWith('/peta') },
  { href: '/melaut', label: 'Melaut', ikon: 'melaut', cocok: (p: string) => p.startsWith('/melaut') || p.startsWith('/kelompok') || p.startsWith('/sar') },
  { href: '/bukti', label: 'Bukti', ikon: 'bukti', cocok: (p: string) => p.startsWith('/bukti') },
  { href: '/akun', label: 'Akun', ikon: 'akun', cocok: (p: string) => p.startsWith('/akun') || p.startsWith('/aktivasi') || p.startsWith('/admin') },
];

/** Tab bawah di HP, baris tautan di layar lebar. */
export function Navigasi() {
  const path = usePathname();
  return (
    <>
      <nav aria-label="Menu utama" className="hidden md:block">
        <ul className="flex gap-1">
          {TAB.map((t) => {
            const aktif = t.cocok(path);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={aktif ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 font-semibold no-underline ${
                    aktif ? 'bg-white text-lambung' : 'text-white/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Ikon nama={t.ikon} width={20} height={20} />
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <nav
        aria-label="Menu utama"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-garis bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {TAB.map((t) => {
            const aktif = t.cocok(path);
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={aktif ? 'page' : undefined}
                  className={`flex min-h-[3.75rem] flex-col items-center justify-center gap-0.5 text-[0.8rem] font-semibold no-underline ${
                    aktif ? 'text-lambung' : 'text-redup'
                  }`}
                >
                  <span className={`rounded-full px-4 py-0.5 ${aktif ? 'bg-sinyal' : ''}`}>
                    <Ikon nama={t.ikon} width={22} height={22} />
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
