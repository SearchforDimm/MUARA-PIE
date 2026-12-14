import type { StatusBmkg } from '@/lib/data';
import { waktuLengkap } from '@/lib/format';
import { Ikon } from './Ikon';

const NAMA_KATEGORI: Record<string, string> = {
  tenang: 'tenang',
  rendah: 'rendah',
  sedang: 'sedang (1,25–2,5 m)',
  tinggi: 'tinggi (2,5–4 m)',
  sangat_tinggi: 'sangat tinggi (4–6 m)',
  ekstrem: 'ekstrem (6–9 m)',
  sangat_ekstrem: 'sangat ekstrem (> 9 m)',
};
const NAMA_WILAYAH: Record<string, string> = {
  perairan_jember: 'Perairan Jember',
  samudra_hindia_selatan_jatim: 'Samudra Hindia selatan Jawa Timur',
};

export const TAUTAN_BMKG = 'https://maritim.bmkg.go.id/';

export function BannerBmkg({ bmkg }: { bmkg: StatusBmkg }) {
  if (!bmkg.override && !bmkg.banner) return null;
  const tinggi = bmkg.override;
  return (
    <section
      aria-label="Peringatan dini BMKG"
      className={`mb-5 rounded-2xl border-2 p-4 md:p-5 ${tinggi ? 'border-t5 bg-t5 text-white' : 'border-sinyal bg-sinyal-muda'}`}
    >
      <div className="flex items-start gap-3">
        <Ikon nama="peringatan" className="mt-0.5 shrink-0" width={28} height={28} />
        <div className="space-y-1.5">
          <p className="font-display text-[1.6rem] font-bold leading-tight">
            {tinggi ? 'Peringatan dini gelombang tinggi dari BMKG' : 'BMKG: gelombang kategori sedang'}
          </p>
          {bmkg.peringatan.map((p) => (
            <p key={p.id}>
              {NAMA_WILAYAH[p.wilayah] ?? p.wilayah}: gelombang {NAMA_KATEGORI[p.kategori] ?? p.kategori}, berlaku sampai{' '}
              {waktuLengkap(p.berlaku_sampai)}.{p.keterangan ? ` ${p.keterangan}` : ''}
            </p>
          ))}
          <p>
            {tinggi
              ? 'Selama peringatan berlaku, semua jam di MUARA pada rentang itu ditampilkan paling berbahaya. Ikuti arahan BMKG dan syahbandar.'
              : 'Perhatikan perkembangan cuaca. Peringatan BMKG selalu didahulukan.'}{' '}
            <a href={TAUTAN_BMKG} className={`underline underline-offset-2 ${tinggi ? 'text-white' : ''}`} rel="noopener noreferrer" target="_blank">
              Buka halaman resmi BMKG Maritim
            </a>
            . Sumber: BMKG.
          </p>
        </div>
      </div>
    </section>
  );
}
