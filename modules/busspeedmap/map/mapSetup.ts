import { getVersion, setWorkerUrl } from 'maplibre-gl';
import type { DataDrivenPropertyValueSpecification, Map as MaplibreMap } from 'maplibre-gl';

// Shared by the bus and subway speed maps, and only reached through their lazy-loaded views.

// maplibre-gl resolves its worker module at runtime via `new URL('./maplibre-gl-worker.mjs',
// import.meta.url)`, built from a template literal rather than a static path -- webpack's
// `new Worker(new URL(...))` bundling only recognises a literal, so it never bundles that
// file, and `import.meta.url` then points at whatever chunk webpack inlined maplibre-gl's
// code into instead of the real one. Left alone, the worker request 404s and the map never
// paints (basemap included) with no maplibre-level error, just a browser-level "module
// script" MIME-type error. `scripts/copy-maplibre-worker.js` vends fixed, unbundled copies
// into public/maplibre-gl/<version>/ on every install; this just points maplibre at them.
// The version in the path gives each upgrade a new URL, so browsers can't reuse an old worker.
setWorkerUrl(`/maplibre-gl/${getVersion()}/maplibre-gl-worker.mjs`);

// CARTO's Positron, and Dark Matter in dark mode. Free to use with attribution, and already the
// basemap TransitMatters uses in otp-app, so there is no per-load billing to worry about here.
export const BASEMAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
export const DARK_BASEMAP_STYLE =
  'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

export const ARROW_IMAGE_ID = 'speed-map-direction-arrow';

/** Below this the segments are too short and dense for arrows to read as anything but noise. */
export const ARROWS_MIN_ZOOM = 13;
export const arrowSize: DataDrivenPropertyValueSpecification<number> = [
  'interpolate',
  ['linear'],
  ['zoom'],
  ARROWS_MIN_ZOOM,
  0.7,
  16,
  1,
  // The leaderboard dialog zooms to 18 on a single segment, where the arrow is the point.
  18,
  1.3,
];

/**
 * A right-pointing chevron, drawn here rather than shipped as a file. A line-placed symbol's
 * icon is rotated so its +x axis follows the line's own drawing order, and every segment is
 * cut from its pattern's shape from-stop to to-stop, so this points the way the bus travels.
 * White on a dark edge, so it reads against every colour on the speed ramp.
 */
export const addArrowImage = (map: MaplibreMap) => {
  if (map.hasImage(ARROW_IMAGE_ID)) return;
  const pixelRatio = 2;
  const size = 16 * pixelRatio;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return;

  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(size * 0.3, size * 0.18);
  context.lineTo(size * 0.68, size * 0.5);
  context.lineTo(size * 0.3, size * 0.82);
  context.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  context.lineWidth = 5 * pixelRatio;
  context.stroke();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2.5 * pixelRatio;
  context.stroke();

  map.addImage(ARROW_IMAGE_ID, context.getImageData(0, 0, size, size), { pixelRatio });
};
