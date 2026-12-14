export default function Memuat() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <p className="sr-only">Menghitung kondisi plawangan…</p>
      <div className="h-64 animate-pulse rounded-3xl bg-garis/60" />
      <div className="h-96 animate-pulse rounded-3xl bg-lambung/20" />
    </div>
  );
}
