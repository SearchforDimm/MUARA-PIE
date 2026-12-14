'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

type Tahap = { jenis: 'memuat' } | { jenis: 'daftar'; factorId: string; qr: string; rahasia: string } | { jenis: 'verifikasi'; factorId: string } | { jenis: 'galat'; pesan: string };

export function Verifikasi2fa() {
  const router = useRouter();
  const [tahap, setTahap] = useState<Tahap>({ jenis: 'memuat' });
  const [kode, setKode] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser();
    (async () => {
      const { data, error } = await sb.auth.mfa.listFactors();
      if (error) return setTahap({ jenis: 'galat', pesan: 'Sesi tidak valid. Masuk ulang.' });
      const terverifikasi = data.totp.find((f) => f.status === 'verified');
      if (terverifikasi) return setTahap({ jenis: 'verifikasi', factorId: terverifikasi.id });
      for (const f of data.all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified')) {
        await sb.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data: d, error: e } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `MUARA admin ${Date.now()}` });
      if (e || !d) return setTahap({ jenis: 'galat', pesan: 'Gagal menyiapkan 2FA.' });
      setTahap({ jenis: 'daftar', factorId: d.id, qr: d.totp.qr_code, rahasia: d.totp.secret });
    })();
  }, []);

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    if (tahap.jenis !== 'daftar' && tahap.jenis !== 'verifikasi') return;
    setSibuk(true);
    setPesan('');
    const { error } = await supabaseBrowser().auth.mfa.challengeAndVerify({ factorId: tahap.factorId, code: kode.replace(/\s/g, '') });
    setSibuk(false);
    if (error) return setPesan('Kode salah atau sudah kedaluwarsa. Coba kode terbaru.');
    router.replace('/admin');
    router.refresh();
  }

  if (tahap.jenis === 'memuat') return <p>Menyiapkan…</p>;
  if (tahap.jenis === 'galat') return <p role="alert">{tahap.pesan}</p>;
  return (
    <form onSubmit={kirim} className="space-y-4">
      {tahap.jenis === 'daftar' && (
        <div className="space-y-2 rounded-2xl bg-white p-4">
          <p>Pindai kode QR ini dengan aplikasi autentikator (Google Authenticator, Aegis, 1Password).</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={tahap.qr} alt="Kode QR untuk aplikasi autentikator" width={200} height={200} className="mx-auto" />
          <p className="break-all text-[0.9rem] text-redup">Atau masukkan kode rahasia: {tahap.rahasia}</p>
        </div>
      )}
      <div>
        <label htmlFor="kode2fa" className="label-isian">
          Kode 6 angka dari aplikasi
        </label>
        <input id="kode2fa" className="isian tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" value={kode} onChange={(e) => setKode(e.target.value)} maxLength={7} required />
      </div>
      {pesan && (
        <p role="alert" className="font-semibold text-t4">
          {pesan}
        </p>
      )}
      <button type="submit" className="tombol w-full" disabled={sibuk}>
        {sibuk ? 'Memeriksa…' : 'Verifikasi'}
      </button>
    </form>
  );
}
