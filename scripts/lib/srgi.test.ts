/**
 * MUARA-PIE · scripts/lib/srgi.test.ts
 * Unit test parser SRGI (tanpa jaringan). Jalankan: npm run test:scripts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GalatSrgi, cariCelah, cekKalibrasiUtc, gabungkan, parseSrgi, potong } from './srgi';

const HEADER = [
  'Prediksi Pasang Surut BIG ',
  'Direktorat Sistem Referensi Geospasial ',
  'Badan Informasi Geospasial ',
  'Email : srgi@big.go.id ',
  'Lat: -8.38  Lon: 113.47 ',
  '',
  ' ',
  '     Lat       Lon        yyyy-mm-dd hh:mm:ss (UTC)     z(m)',
  ' ',
].join('\r\n'); // CRLF sengaja: file sering diedit di Windows

const baris = (t: string, z: string) => `    -8.3800  113.4700     ${t}    ${z}`;

test('parse header 9 baris + data, CRLF', () => {
  const h = parseSrgi(`${HEADER}\r\n${baris('2027-01-01 00:00:00', '-0.502')}\r\n${baris('2027-01-01 01:00:00', '-0.581')}\r\n`, 'a.txt');
  assert.equal(h.barisHeader, 9);
  assert.equal(h.baris.length, 2);
  assert.deepEqual(h.baris[0], { waktuUtcMs: Date.UTC(2027, 0, 1, 0), elevasiM: -0.502 });
});

test('tolak file tanpa pernyataan (UTC) di header', () => {
  const tanpaUtc = HEADER.replace('(UTC)', '(WIB)');
  assert.throws(() => parseSrgi(`${tanpaUtc}\n${baris('2027-01-01 00:00:00', '0.1')}`, 'b.txt'), GalatSrgi);
});

test('tolak stasiun lain', () => {
  const lain = `${HEADER}\n    -7.2000  112.7000     2027-01-01 00:00:00    0.100`;
  assert.throws(() => parseSrgi(lain, 'c.txt'), /bukan Puger/);
});

test('tolak baris rusak di tengah data & elevasi tak wajar', () => {
  assert.throws(() => parseSrgi(`${HEADER}\n${baris('2027-01-01 00:00:00', '0.1')}\nSAMPAH\n`, 'd.txt'), /tidak dikenali/);
  assert.throws(() => parseSrgi(`${HEADER}\n${baris('2027-01-01 00:00:00', '7.500')}`, 'e.txt'), /di luar/);
  assert.throws(() => parseSrgi(`${HEADER}\n${baris('2027-02-30 00:00:00', '0.1')}`, 'f.txt'), /tidak valid/);
});

test('gabungkan: duplikat identik dibuang, konflik nilai = galat', () => {
  const a = parseSrgi(`${HEADER}\n${baris('2027-01-01 00:00:00', '-0.502')}\n${baris('2027-01-01 01:00:00', '-0.581')}`, 'a.txt');
  const b = parseSrgi(`${HEADER}\n${baris('2027-01-01 01:00:00', '-0.581')}\n${baris('2027-01-01 02:00:00', '-0.529')}`, 'b.txt');
  const g = gabungkan([a, b]);
  assert.equal(g.seri.length, 3);
  assert.equal(g.duplikatIdentik, 1);
  assert.equal(g.seri[1]!.sumberFile, 'a.txt');
  const konflik = parseSrgi(`${HEADER}\n${baris('2027-01-01 01:00:00', '0.999')}`, 'k.txt');
  assert.throws(() => gabungkan([a, konflik]), /Konflik/);
});

test('cariCelah mendeteksi jam hilang', () => {
  const a = parseSrgi(`${HEADER}\n${baris('2027-01-01 00:00:00', '0.1')}\n${baris('2027-01-01 03:00:00', '0.2')}`, 'g.txt');
  assert.deepEqual(cariCelah(a.baris).map((c) => c.jamHilang), [2]);
});

test('kalibrasi zona waktu: UTC cocok, WIB tidak', () => {
  // nilai asli file SRGI di sekitar titik kalibrasi
  const k = parseSrgi(`${HEADER}\n${baris('2025-09-24 22:00:00', '-1.110')}\n${baris('2025-09-25 05:00:00', '0.610')}`, 'h.txt');
  const hasil = cekKalibrasiUtc(k.baris);
  assert.equal(hasil.lulus, true);
  assert.equal(hasil.nilaiWib, 0.61);
  // jika file sebenarnya WIB, nilai di "22:00" akan pasang -> gagal
  const salah = parseSrgi(`${HEADER}\n${baris('2025-09-24 22:00:00', '0.610')}`, 'i.txt');
  assert.equal(cekKalibrasiUtc(salah.baris).lulus, false);
});

test('potong batch', () => {
  assert.deepEqual(potong([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});
