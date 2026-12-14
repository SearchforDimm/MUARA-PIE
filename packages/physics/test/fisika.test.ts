import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bilanganGelombangEksak,
  bilanganGelombangHunt,
  cariJendelaTenang,
  hitungJam,
  hitungRamalan,
  jelaskanJam,
  konteksPerahu,
  koefisienShoaling,
  kuantilDari,
  normalisasiSkenario,
  pengaruhArus,
  persentilDari,
  refraksi,
  sifatGelombang,
  sifatLautDalam,
  sudutDatang,
  tentukanTingkat,
  type Klimatologi,
} from '../src/index';

const dekat = (a: number, b: number, tolRel: number, pesan?: string) =>
  assert.ok(Math.abs(a - b) <= tolRel * Math.abs(b), pesan ?? `${a} ≉ ${b} (tol ${tolRel})`);

describe('relasi dispersi (Hunt)', () => {
  it('cocok dengan solusi eksak Newton, galat < 0,25 % di semua kedalaman', () => {
    for (const T of [4, 6, 8, 10, 12, 14, 16, 20]) {
      for (const h of [0.3, 0.5, 1, 2, 3, 5, 7, 10, 15, 30, 100, 880]) {
        dekat(bilanganGelombangHunt(h, T), bilanganGelombangEksak(h, T), 2.5e-3, `T=${T} h=${h}`);
      }
    }
  });

  it('laut dalam: L0 = gT²/2π (T = 10 s → 156,1 m)', () => {
    dekat(sifatLautDalam(10).L, 156.13, 1e-3);
    dekat(sifatGelombang(1000, 10).L, 156.13, 1e-3);
  });

  it('tabel gelombang linear: d/L0 = 0,10 → d/L = 0,1410', () => {
    const T = 10;
    const L0 = sifatLautDalam(T).L;
    const h = 0.1 * L0;
    dekat(h / sifatGelombang(h, T).L, 0.141, 2e-3);
  });

  it('perairan dangkal: C → √(gh)', () => {
    const s = sifatGelombang(0.5, 20);
    dekat(s.C, Math.sqrt(9.81 * 0.5), 1e-2);
    dekat(s.n, 1, 1e-2);
  });

  it('menolak input tidak valid', () => {
    assert.throws(() => bilanganGelombangHunt(0, 10));
    assert.throws(() => bilanganGelombangHunt(5, -1));
  });
});

describe('shoaling', () => {
  it('tabel gelombang linear: Ks(d/L0 = 0,10) = 0,9329', () => {
    const L0 = sifatLautDalam(10).L;
    dekat(koefisienShoaling(0.1 * L0, 10), 0.9329, 2e-3);
  });

  it('Ks minimum ≈ 0,913 lalu naik lagi di perairan dangkal', () => {
    const L0 = sifatLautDalam(12).L;
    let min = Infinity;
    for (let r = 0.01; r < 0.5; r += 0.001) min = Math.min(min, koefisienShoaling(r * L0, 12));
    dekat(min, 0.913, 2e-3);
    assert.ok(koefisienShoaling(2, 12) > 1.3);
  });

  it('periode lebih panjang meninggi lebih banyak di kedalaman yang sama', () => {
    assert.ok(koefisienShoaling(2, 14) > koefisienShoaling(2, 8));
  });
});

describe('refraksi (Snell, kontur sejajar)', () => {
  it('sudut datang dihitung terhadap arah hadap muara', () => {
    assert.equal(sudutDatang(198, 230), -32);
    assert.equal(sudutDatang(10, 350), 20);
    assert.equal(sudutDatang(230, 230), 0);
  });

  it('datang tegak lurus: Kr = 1', () => {
    dekat(refraksi(3, 12, 0).Kr, 1, 1e-9);
  });

  it('datang miring: sudut mengecil di perairan dangkal dan Kr < 1', () => {
    const r = refraksi(3, 12, -32);
    assert.ok(Math.abs(r.theta) < 32 && Math.abs(r.theta) > 0);
    assert.ok(r.Kr < 1 && r.Kr > 0.85);
    // Snell: sin θ / C konstan
    const C0 = sifatLautDalam(12).C;
    const C = sifatGelombang(3, 12).C;
    dekat(Math.sin((r.theta * Math.PI) / 180) / C, Math.sin((-32 * Math.PI) / 180) / C0, 1e-9);
  });

  it('arah dari darat dibatasi dan ditandai', () => {
    assert.equal(refraksi(3, 10, 120).dibatasi, true);
  });
});

describe('arus sungai berlawanan', () => {
  it('tanpa arus faktor = 1', () => {
    assert.equal(pengaruhArus(3, 12, 0).faktor, 1);
  });
  it('arus berlawanan meninggikan ombak, makin kuat makin tinggi', () => {
    const a = pengaruhArus(3, 12, 0.5).faktor;
    const b = pengaruhArus(3, 12, 1.0).faktor;
    assert.ok(a > 1 && b > a, `${a} ${b}`);
  });
  it('arus sangat kuat memblokir ombak periode pendek', () => {
    assert.equal(pengaruhArus(3, 4, 3).terblokir, true);
  });
});

describe('ensemble skenario', () => {
  const ganas = { waktu: '2025-09-24T22:00:00Z', hs: 1.96, tm: 11.9, arah: 205, muka_laut: -1.11 };
  const tenang = { waktu: '2022-08-14T03:00:00Z', hs: 1.22, tm: 9.15, arah: 200, muka_laut: 1.26 };

  it('skenario bawaan = 4 kedalaman × 4 γ = 16', () => {
    assert.equal(hitungJam(ganas).skenario.length, 16);
    assert.equal(hitungJam(ganas).jumlah_skenario, 16);
  });

  it('25 Sep 2025 05.00 WIB (KM Bintang): semua skenario pecah', () => {
    const j = hitungJam(ganas);
    assert.equal(j.jumlah_pecah, 16);
    assert.ok(j.rasio_median > 2);
  });

  it('14 Agu 2022 (pagi tenang, pasang tinggi): tidak ada yang pecah', () => {
    const j = hitungJam(tenang);
    assert.equal(j.jumlah_pecah, 0);
    assert.ok(j.rasio_median < 0.6);
  });

  it('rasio naik saat surut, turun saat pasang (input lain sama)', () => {
    const a = hitungJam({ ...ganas, muka_laut: -0.9 }).rasio_median;
    const b = hitungJam({ ...ganas, muka_laut: 0.9 }).rasio_median;
    assert.ok(a > b);
  });

  it('H_celah tidak pernah melebihi batas pecah γh', () => {
    for (const s of hitungJam(ganas).skenario) assert.ok(s.H_celah <= s.gamma * s.h + 1e-3);
  });

  it('arus sungai menambah jumlah skenario', () => {
    const j = hitungJam(ganas, { ...normalisasiSkenario(null), arus_sungai_ms: [0, 0.5] });
    assert.equal(j.skenario.length, 32);
  });

  it('transek: ombak besar pecah lebih jauh dari muara daripada ombak kecil', () => {
    const transek = [] as { jarak_m: number; lat: number; lon: number; elevasi_msl_m: number }[];
    for (let x = 5000; x >= 0; x -= 100) transek.push({ jarak_m: x, lat: 0, lon: 0, elevasi_msl_m: -(1 + x / 100) });
    const besar = hitungJam({ ...ganas, hs: 3.5 }, undefined, { transek });
    const kecil = hitungJam({ ...ganas, hs: 1.2 }, undefined, { transek });
    assert.ok((besar.jarak_pecah?.median ?? 0) > (kecil.jarak_pecah?.median ?? 0));
  });
});

describe('persentil & tingkat', () => {
  it('kuantil dan persentil konsisten', () => {
    const sampel = Array.from({ length: 1001 }, (_, i) => i / 10);
    const q = kuantilDari(sampel);
    assert.equal(q.length, 101);
    dekat(persentilDari(q, 50), 50, 1e-6);
    assert.equal(persentilDari(q, -1), 0);
    assert.equal(persentilDari(q, 1000), 100);
  });

  it('pagar fisika: tidak ada yang pecah → paling tinggi Sedang', () => {
    assert.equal(tentukanTingkat(99, 0, 16).tingkat, 2);
  });
  it('pagar fisika: semua pecah → paling rendah Lebih berbahaya', () => {
    assert.equal(tentukanTingkat(10, 16, 16).tingkat, 3);
  });
  it('BMKG kategori tinggi → selalu Paling berbahaya', () => {
    assert.equal(tentukanTingkat(5, 0, 16, true).tingkat, 5);
  });
  it('tidak ada label "aman"', () => {
    for (let t = 0; t <= 100; t += 5) assert.ok(!/aman/i.test(tentukanTingkat(t, 8, 16).label));
  });
});

describe('ramalan, jendela tenang, penjelasan', () => {
  const datar = Array.from({ length: 101 }, (_, i) => i / 40);
  const klim: Klimatologi = {
    sumber: 'uji',
    rasio_pagi: Array.from({ length: 12 }, () => datar),
    hs_semua: Array.from({ length: 12 }, () => datar),
    n_rasio_pagi: [],
    n_hs: [],
  };
  const input = Array.from({ length: 24 }, (_, i) => ({
    waktu: new Date(Date.UTC(2026, 11, 14, i)).toISOString(),
    hs: 1.6,
    tm: 11,
    arah: 200,
    muka_laut: 1.0 * Math.sin((i / 12.4) * 2 * Math.PI),
  }));

  it('menghasilkan 24 jam dan jendela tenang saat pasang', () => {
    const r = hitungRamalan(input, klim);
    assert.equal(r.jam.length, 24);
    assert.ok(r.jendela_tenang.length >= 1);
    for (const w of r.jendela_tenang) {
      const jamDiJendela = r.jam.filter((j) => j.waktu >= w.mulai && j.waktu < w.selesai);
      assert.ok(jamDiJendela.every((j) => j.tingkat_celah.tingkat <= 2));
    }
  });

  it('BMKG override membuat semua jam paling berbahaya dan tanpa jendela tenang', () => {
    const r = hitungRamalan(input, klim, undefined, { bmkgOverride: true });
    assert.ok(r.jam.every((j) => j.tingkat_celah.tingkat === 5));
    assert.equal(cariJendelaTenang(r.jam).length, 0);
  });

  it('override BMKG hanya berlaku di jam selama peringatan aktif', () => {
    const batas = input[11].waktu;
    const r = hitungRamalan(input, klim, undefined, { bmkgOverride: (w) => w <= batas });
    assert.ok(r.jam.slice(0, 12).every((j) => j.tingkat_celah.tingkat === 5));
    assert.ok(r.jam.slice(12).every((j) => j.tingkat_celah.alasan !== 'bmkg'));
  });

  it('angka di teks penjelasan sama dengan angka mesin', () => {
    const r = hitungRamalan(input, klim);
    const j = r.jam[6];
    const teks = jelaskanJam(j).kalimat.join(' ');
    assert.ok(teks.includes(`${j.jumlah_pecah === 0 ? 'Tidak ada dari ' + j.jumlah_skenario : j.jumlah_pecah}`));
    assert.ok(teks.includes(String(Math.round(j.persentil_celah)) + '%'));
    assert.ok(teks.includes('1,6 m'));
  });

  it('konteks perahu jukung (12 × 1,3 m)', () => {
    const k = konteksPerahu(1.8, 12, 1.3);
    dekat(k.rasio_lebar, 1.38, 1e-2);
    assert.ok(k.catatan.some((c) => c.includes('Wolfson')));
  });
});
