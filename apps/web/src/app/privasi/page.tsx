import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privasi' };

export default function HalamanPrivasi() {
  return (
    <article className="max-w-[44rem] space-y-4">
      <h1 className="font-display text-[2.6rem] font-bold leading-none">Privasi</h1>
      <p>MUARA mengambil data seminimal mungkin, mengacu pada UU Pelindungan Data Pribadi No. 27 Tahun 2022.</p>
      <h2 className="font-display text-[1.7rem] font-bold">Yang kami simpan</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Nama panggilan, nomor HP, kelompok dan desa.</li>
        <li>Data perahu: nama, jenis, panjang, lebar.</li>
        <li>Rencana melaut: jumlah awak, jam berangkat dan perkiraan pulang, zona tujuan kasar, kontak darurat bila diisi.</li>
      </ul>
      <h2 className="font-display text-[1.7rem] font-bold">Yang sengaja tidak kami ambil</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>NIK, KTP, atau KK.</li>
        <li>Lokasi GPS. Zona tujuan diisi kasar oleh nelayan sendiri.</li>
        <li>Nama setiap awak.</li>
      </ul>
      <h2 className="font-display text-[1.7rem] font-bold">Siapa yang bisa melihat</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Nelayan melihat datanya sendiri.</li>
        <li>Ketua kelompok melihat anggota, perahu, dan rencana melaut kelompoknya saja.</li>
        <li>Mitra SAR hanya melihat perahu yang terlambat pulang.</li>
        <li>Admin tidak bisa membaca rencana melaut dan perahu nelayan. Pembatasan ini dijalankan oleh database, bukan hanya oleh tampilan.</li>
      </ul>
      <h2 className="font-display text-[1.7rem] font-bold">Berapa lama disimpan</h2>
      <p>
        Catatan melaut dihapus otomatis 90 hari setelah selesai. Undangan yang sudah dipakai atau kedaluwarsa dihapus setelah 30 hari. PIN tidak
        pernah disimpan dalam bentuk aslinya. Audit log hanya mencatat perubahan tanpa nama, nomor HP, atau zona.
      </p>
      <p>Untuk menghapus akun, hubungi ketua kelompok atau admin tim MUARA.</p>
    </article>
  );
}
