/** Format waktu & angka untuk tampilan (selalu WIB, gaya Indonesia). */
const ZONA = 'Asia/Jakarta';

export function jamWib(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA })
    .format(new Date(iso))
    .replace(':', '.');
}

export function jamSaja(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', hour12: false, timeZone: ZONA }).format(new Date(iso));
}

export function hariWib(iso: string, opsi: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'short' }): string {
  return new Intl.DateTimeFormat('id-ID', { ...opsi, timeZone: ZONA }).format(new Date(iso));
}

export function tanggalPanjang(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA }).format(
    new Date(iso),
  );
}

export function waktuLengkap(iso: string): string {
  return `${hariWib(iso, { weekday: 'short', day: 'numeric', month: 'short' })}, ${jamWib(iso)} WIB`;
}

/** Kunci tanggal WIB (YYYY-MM-DD) untuk mengelompokkan per hari. */
export function kunciHari(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

export function labelHariRelatif(iso: string, acuanIso: string): string {
  const a = kunciHari(acuanIso);
  const b = kunciHari(iso);
  const selisih = Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  if (selisih === 0) return 'Hari ini';
  if (selisih === 1) return 'Besok';
  if (selisih === 2) return 'Lusa';
  return hariWib(iso, { weekday: 'long' });
}

export function angka(x: number | null | undefined, digit = 1): string {
  if (x == null || !Number.isFinite(x)) return '–';
  return x.toLocaleString('id-ID', { minimumFractionDigits: digit, maximumFractionDigits: digit });
}

export function bertanda(x: number, digit = 2): string {
  const s = angka(Math.abs(x), digit);
  return x < 0 ? `−${s}` : x > 0 ? `+${s}` : s;
}

/** datetime-local (WIB) → ISO UTC */
export function wibLokalKeIso(nilai: string): string {
  return new Date(`${nilai}:00+07:00`).toISOString();
}

/** ISO → nilai input datetime-local dalam WIB */
export function isoKeWibLokal(iso: string): string {
  const d = new Date(Date.parse(iso) + 7 * 3600_000);
  return d.toISOString().slice(0, 16);
}

/** Durasi singkat: "1 j 20 m" */
export function durasi(ms: number): string {
  const menit = Math.max(0, Math.round(ms / 60_000));
  const j = Math.floor(menit / 60);
  const m = menit % 60;
  return j ? `${j} j ${m} m` : `${m} m`;
}

/** Nomor HP 628xx → 08xx untuk tampilan. */
export function tampilHp(hp: string | null | undefined): string {
  if (!hp) return '–';
  return hp.startsWith('62') ? `0${hp.slice(2)}` : hp;
}

/** Waktu sekarang (ms). Dipisah agar komponen server tidak memanggil Date.now() langsung saat render. */
export function sekarangMs(): number {
  return Date.now();
}
