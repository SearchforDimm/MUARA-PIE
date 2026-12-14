import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './globals.css';
import { Navigasi } from '@/components/Navigasi';

export const metadata: Metadata = {
  title: { default: 'MUARA · Kondisi plawangan Puger', template: '%s · MUARA' },
  description:
    'Perkiraan kondisi plawangan (mulut muara) Puger per jam untuk nelayan kecil, dihitung dari ramalan gelombang, pasang surut BIG, dan fisika gelombang. Bukan status aman: keputusan tetap di tangan nakhoda.',
  applicationName: 'MUARA',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
};

export const viewport: Viewport = {
  themeColor: '#0e2a47',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="id">
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#isi"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-sinyal focus:px-4 focus:py-2"
        >
          Lewati ke isi
        </a>
        <header className="bg-lambung text-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
            <Link href="/" className="flex items-baseline gap-3 text-white no-underline">
              <span className="font-display text-[1.9rem] font-bold leading-none tracking-wide">MUARA</span>
              <span className="text-[0.95rem] text-white/80">Plawangan Puger, Jember</span>
            </Link>
            <Navigasi />
          </div>
        </header>
        <main id="isi" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 md:px-6 md:pb-14">
          {children}
        </main>
        <footer className="hidden border-t border-garis bg-white md:block">
          <div className="mx-auto max-w-6xl px-6 py-5 text-[0.9rem] text-redup">
            MUARA tidak pernah menyatakan kondisi aman. Keputusan tetap di tangan nakhoda, dan peringatan BMKG selalu
            didahulukan. Data gelombang: Open-Meteo.com (CC BY 4.0) · Prediksi pasang surut: BIG (SRGI) · Batimetri:
            BATNAS, BIG.{' '}
            <Link href="/privasi" className="tautan">
              Privasi
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
