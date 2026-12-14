'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GeoJSONSource, Map as PetaML } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export interface JamPeta {
  waktu: string;
  label: string;
  tingkat: number;
  labelTingkat: string;
  hs: number;
  arah: number | null;
  eta: number;
  median: number | null;
  terdekat: number | null;
  terjauh: number | null;
}

interface Props {
  jam: JamPeta[];
  transek: { jarak_m: number; lat: number; lon: number }[];
  muara: { lat: number; lon: number };
  model: { lat: number; lon: number };
  arahHadap: number;
}

const WARNA = ['', '#a8dccb', '#f2c94c', '#e8862c', '#c63d22', '#6e1f3a'];
const R = 6371000;

function geser(lat: number, lon: number, bearingDeg: number, m: number): [number, number] {
  const b = (bearingDeg * Math.PI) / 180;
  const dLat = (m * Math.cos(b)) / R;
  const dLon = (m * Math.sin(b)) / (R * Math.cos((lat * Math.PI) / 180));
  return [lon + (dLon * 180) / Math.PI, lat + (dLat * 180) / Math.PI];
}

function titikPadaJarak(transek: Props['transek'], jarak: number) {
  const urut = [...transek].sort((a, b) => a.jarak_m - b.jarak_m);
  for (let i = 1; i < urut.length; i++) {
    if (jarak <= urut[i].jarak_m) {
      const a = urut[i - 1];
      const c = urut[i];
      const t = (jarak - a.jarak_m) / (c.jarak_m - a.jarak_m);
      return { lat: a.lat + (c.lat - a.lat) * t, lon: a.lon + (c.lon - a.lon) * t };
    }
  }
  return urut[urut.length - 1];
}

/** Pita sejajar pantai (kontur dianggap sejajar) antara dua jarak dari muara. */
function pita(transek: Props['transek'], dari: number, sampai: number, arahHadap: number, setengahPanjang = 900) {
  const sejajar = arahHadap - 90; // arah garis pantai
  const a = titikPadaJarak(transek, Math.min(dari, sampai));
  const b = titikPadaJarak(transek, Math.max(dari, sampai) + 15);
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [
          geser(a.lat, a.lon, sejajar, -setengahPanjang),
          geser(a.lat, a.lon, sejajar, setengahPanjang),
          geser(b.lat, b.lon, sejajar, setengahPanjang),
          geser(b.lat, b.lon, sejajar, -setengahPanjang),
          geser(a.lat, a.lon, sejajar, -setengahPanjang),
        ],
      ],
    },
  };
}

const GAYA_DARING = 'https://tiles.openfreemap.org/styles/positron';
const GAYA_POLOS = { version: 8, sources: {}, layers: [{ id: 'latar', type: 'background', paint: { 'background-color': '#dfe8ee' } }] };

const KOSONG = { type: 'FeatureCollection' as const, features: [] };

export function PetaMuara({ jam, transek, muara, model, arahHadap }: Props) {
  const wadah = useRef<HTMLDivElement>(null);
  const peta = useRef<PetaML | null>(null);
  const [siap, setSiap] = useState(false);
  const [gagal, setGagal] = useState(false);
  const [i, setI] = useState(0);
  const j = jam[i];

  const garisTransek = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: [...transek].sort((a, b) => b.jarak_m - a.jarak_m).map((t) => [t.lon, t.lat]) },
    }),
    [transek],
  );

  useEffect(() => {
    if (!wadah.current) return;
    let m: PetaML | null = null;
    let batal = false;
    (async () => {
    const maplibregl = await import('maplibre-gl');
    maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
    // Peta dasar daring; bila gagal dimuat (sinyal lemah), tetap gambar transek & zona di latar polos.
    let gaya: string | object = GAYA_DARING;
    try {
      const r = await fetch(GAYA_DARING, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error();
    } catch {
      gaya = GAYA_POLOS;
      setGagal(true);
    }
    if (batal || !wadah.current) return;
    try {
      m = new maplibregl.Map({
        container: wadah.current,
        style: gaya as string,
        center: [muara.lon, muara.lat - 0.012],
        zoom: 13.2,
        attributionControl: { compact: true },
        cooperativeGestures: true,
      });
    } catch {
      setGagal(true);
      return;
    }
    const mm = m;
    peta.current = mm;
    mm.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    mm.on('error', () => undefined);
    mm.on('load', () => {
      mm.addSource('transek', { type: 'geojson', data: garisTransek });
      mm.addSource('ketidakpastian', { type: 'geojson', data: KOSONG });
      mm.addSource('zona', { type: 'geojson', data: KOSONG });
      mm.addSource('titik', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            { type: 'Feature', properties: { nama: 'Mulut muara (plawangan)' }, geometry: { type: 'Point', coordinates: [muara.lon, muara.lat] } },
            { type: 'Feature', properties: { nama: 'Titik model gelombang' }, geometry: { type: 'Point', coordinates: [model.lon, model.lat] } },
          ],
        },
      });
      mm.addLayer({ id: 'ketidakpastian', type: 'fill', source: 'ketidakpastian', paint: { 'fill-color': '#0e2a47', 'fill-opacity': 0.14 } });
      mm.addLayer({ id: 'zona', type: 'fill', source: 'zona', paint: { 'fill-color': ['get', 'warna'], 'fill-opacity': 0.75 } });
      mm.addLayer({ id: 'zona-tepi', type: 'line', source: 'zona', paint: { 'line-color': '#0e2a47', 'line-width': 1.5 } });
      mm.addLayer({ id: 'transek', type: 'line', source: 'transek', paint: { 'line-color': '#0e2a47', 'line-width': 2, 'line-dasharray': [2, 2] } });
      mm.addLayer({
        id: 'titik',
        type: 'circle',
        source: 'titik',
        paint: { 'circle-radius': 7, 'circle-color': '#f2c230', 'circle-stroke-color': '#0e2a47', 'circle-stroke-width': 2.5 },
      });
      setSiap(true);
    });
    })();
    return () => {
      batal = true;
      (m as PetaML | null)?.remove();
      peta.current = null;
    };
  }, [garisTransek, muara, model]);

  useEffect(() => {
    const m = peta.current;
    if (!m || !siap || !j) return;
    const z = m.getSource('zona') as GeoJSONSource;
    const u = m.getSource('ketidakpastian') as GeoJSONSource;
    if (j.median != null) {
      const f = pita(transek, j.median, 0, arahHadap);
      z.setData({ type: 'FeatureCollection', features: [{ ...f, properties: { warna: WARNA[j.tingkat] } }] });
    } else z.setData(KOSONG);
    if (j.terjauh != null) {
      u.setData({ type: 'FeatureCollection', features: [pita(transek, j.terjauh, 0, arahHadap, 1100)] });
    } else u.setData(KOSONG);
  }, [i, siap, j, transek, arahHadap]);

  if (!j) return null;
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl border-2 border-lambung bg-[#dfe8ee]">
        <div ref={wadah} className="h-[58vh] min-h-[22rem] w-full" role="region" aria-label="Peta mulut muara Puger" />
        {gagal && (
          <p className="absolute bottom-3 left-3 right-3 rounded-lg bg-white/95 px-3 py-2 text-[0.9rem]">
            Peta dasar tidak bisa dimuat (koneksi lemah). Transek dan zona pecah tetap digambar.
          </p>
        )}
        {j.arah != null && (
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-[0.95rem] font-semibold shadow-sm">
            <svg width="22" height="22" viewBox="0 0 24 24" style={{ transform: `rotate(${j.arah}deg)` }} aria-hidden="true">
              <path d="M12 3v18m0 0-6-6m6 6 6-6" stroke="#0e2a47" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            </svg>
            Ombak dari {Math.round(j.arah)}°
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white p-4 md:p-5">
        <label htmlFor="penggeser-jam" className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-display text-[1.6rem] font-bold leading-none">{j.label}</span>
          <span data-tingkat={j.tingkat} className="bg-tk rounded-full px-3 py-0.5 font-bold">
            {j.labelTingkat}
          </span>
        </label>
        <input
          id="penggeser-jam"
          type="range"
          min={0}
          max={jam.length - 1}
          value={i}
          onChange={(e) => setI(Number(e.target.value))}
          className="mt-3 h-10 w-full accent-[#0e2a47]"
          aria-valuetext={`${j.label}, ${j.labelTingkat}`}
        />
        <p className="mt-2" aria-live="polite">
          Ombak lepas pantai {j.hs.toLocaleString('id-ID', { maximumFractionDigits: 1 })} m, muka laut{' '}
          {j.eta.toLocaleString('id-ID', { maximumFractionDigits: 2, signDisplay: 'exceptZero' })} m.{' '}
          {j.median != null
            ? `Ombak mulai pecah sekitar ${Math.round(j.median / 10) * 10} m dari mulut muara (nilai tengah skenario${j.terjauh != null ? `, paling jauh ${Math.round(j.terjauh / 10) * 10} m` : ''}).`
            : j.terjauh != null
              ? `Kurang dari separuh skenario memperkirakan ombak pecah. Paling jauh ${Math.round(j.terjauh / 10) * 10} m dari mulut muara.`
              : 'Tidak ada skenario yang memperkirakan ombak pecah sebelum mulut muara.'}
        </p>
      </div>
    </div>
  );
}
