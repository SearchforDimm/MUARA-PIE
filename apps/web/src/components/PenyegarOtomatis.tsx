'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Muat ulang data papan laut tiap 60 detik. Bila ada perahu yang baru terlambat
 * dan izin notifikasi diberikan, tampilkan notifikasi browser.
 */
export function PenyegarOtomatis({ terlambat }: { terlambat: { id: string; teks: string }[] }) {
  const router = useRouter();
  const sudah = useRef<Set<string> | null>(null);
  const izinAwal = useSyncExternalStore(
    () => () => undefined,
    () => (typeof Notification === 'undefined' ? 'tidak_didukung' : Notification.permission),
    () => 'tidak_didukung' as const,
  );
  const [izinBaru, setIzin] = useState<NotificationPermission | null>(null);
  const izin = izinBaru ?? izinAwal;

  useEffect(() => {
    const t = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(t);
  }, [router]);

  useEffect(() => {
    if (sudah.current === null) {
      sudah.current = new Set(terlambat.map((x) => x.id));
      return;
    }
    for (const x of terlambat) {
      if (!sudah.current.has(x.id)) {
        sudah.current.add(x.id);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('MUARA: perahu terlambat pulang', { body: x.teks, tag: x.id });
        }
      }
    }
  }, [terlambat]);

  if (izin === 'granted' || izin === 'tidak_didukung') {
    return <p className="text-[0.92rem] text-redup">Papan ini diperbarui otomatis tiap menit.</p>;
  }
  return (
    <p className="flex flex-wrap items-center gap-3 text-[0.95rem]">
      Papan ini diperbarui otomatis tiap menit.
      {izin === 'default' && (
        <button type="button" className="tautan font-semibold" onClick={() => Notification.requestPermission().then(setIzin)}>
          Nyalakan notifikasi di HP ini
        </button>
      )}
    </p>
  );
}
