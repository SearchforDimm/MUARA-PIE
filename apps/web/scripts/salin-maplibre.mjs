// Salin worker MapLibre ke public/ supaya bisa dimuat sebagai Web Worker (bundler tidak menyalinnya).
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve('maplibre-gl/dist/maplibre-gl.css'));
mkdirSync(new URL('../public/maplibre/', import.meta.url), { recursive: true });
copyFileSync(join(dist, 'maplibre-gl-worker.mjs'), new URL('../public/maplibre/maplibre-gl-worker.mjs', import.meta.url));
console.log('maplibre worker disalin ke public/maplibre/');
