import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

// Default: OpenFreeMap's Liberty style (OpenStreetMap data), free with no key, account or usage limit. Satellite: Esri
// World Imagery with labels, roads and borders from OpenFreeMap, copied from UDAI's src/lib/satellite-style.ts.

export type Basemap = "street" | "satellite";

// Satellite stops where Esri's imagery runs out in many places. The street map's data goes to zoom 14 and is drawn
// enlarged beyond that, so it is stopped before it becomes bare.
export const maxZoomFor = (basemap: Basemap) => (basemap === "satellite" ? 17.4 : 18);

// The style's own disputed borders are left out, so only the India boundary layer shows there.
export const HIDDEN_LAYERS = ["boundary_disputed"];

// Vector label layers rendered on top of satellite imagery.
// These are standard OpenMapTiles-schema layers styled for
// high contrast on dark satellite backgrounds.
const VECTOR_LABEL_LAYERS = [
    // ── Country boundaries ─────────────────────────────────
    {
        id: 'sat-boundary-country',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        // Not in UDAI: leaves out the tiles' own disputed lines, so only the India boundary layer shows there.
        filter: ['all', ['==', 'admin_level', 2], ['!=', 'disputed', 1]],
        paint: {
            'line-color': 'rgba(255,255,255,0.45)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1.8, 10, 2.5],
            'line-dasharray': [3, 2],
        },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
    },
    // ── State / province boundaries ───────────────────────
    {
        id: 'sat-boundary-state',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        minzoom: 3,
        filter: ['==', 'admin_level', 4],
        paint: {
            'line-color': 'rgba(255,255,255,0.25)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 8, 1.2],
            'line-dasharray': [4, 3],
        },
        layout: { 'line-join': 'round' },
    },
    // ── Major roads (visible from zoom 10) ────────────────
    {
        id: 'sat-road-major',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: ['in', 'class', 'motorway', 'trunk', 'primary'],
        paint: {
            'line-color': 'rgba(255,255,255,0.25)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 16, 3],
        },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
    },
    // ── Water labels ──────────────────────────────────────
    {
        id: 'sat-label-water',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'water_name',
        minzoom: 3,
        layout: {
            'text-font': ['Open Sans Italic'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10, 8, 14],
            'text-letter-spacing': 0.15,
            'text-max-width': 8,
        },
        paint: {
            'text-color': 'rgba(140,200,255,0.85)',
            'text-halo-color': 'rgba(0,0,0,0.7)',
            'text-halo-width': 1.5,
        },
    },
    // ── Country labels ────────────────────────────────────
    {
        id: 'sat-label-country',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['==', 'class', 'country'],
        maxzoom: 7,
        layout: {
            'text-font': ['Open Sans Bold'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': ['interpolate', ['linear'], ['zoom'], 1, 10, 4, 14, 6, 18],
            'text-transform': 'uppercase',
            'text-letter-spacing': 0.15,
            'text-max-width': 8,
        },
        paint: {
            'text-color': 'rgba(255,255,255,0.92)',
            'text-halo-color': 'rgba(0,0,0,0.75)',
            'text-halo-width': 2,
        },
    },
    // ── State / province labels ───────────────────────────
    {
        id: 'sat-label-state',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['==', 'class', 'state'],
        minzoom: 4,
        maxzoom: 10,
        layout: {
            'text-font': ['Open Sans Bold'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4, 9, 7, 13, 9, 16],
            'text-transform': 'uppercase',
            'text-letter-spacing': 0.1,
            'text-max-width': 8,
        },
        paint: {
            'text-color': 'rgba(255,255,255,0.78)',
            'text-halo-color': 'rgba(0,0,0,0.7)',
            'text-halo-width': 1.8,
        },
    },
    // ── City labels (large) ──────────────────────────────
    {
        id: 'sat-label-city-large',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['==', 'class', 'city'],
        minzoom: 4,
        maxzoom: 14,
        layout: {
            'text-font': ['Open Sans Semibold'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': ['interpolate', ['linear'], ['zoom'], 4, 8, 8, 14, 12, 18],
            'text-max-width': 8,
        },
        paint: {
            'text-color': 'rgba(255,255,255,0.88)',
            'text-halo-color': 'rgba(0,0,0,0.65)',
            'text-halo-width': 1.5,
        },
    },
    // ── Town labels ──────────────────────────────────────
    {
        id: 'sat-label-town',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['==', 'class', 'town'],
        minzoom: 8,
        maxzoom: 16,
        layout: {
            'text-font': ['Open Sans Regular'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': ['interpolate', ['linear'], ['zoom'], 8, 9, 12, 13],
            'text-max-width': 8,
        },
        paint: {
            'text-color': 'rgba(255,255,255,0.75)',
            'text-halo-color': 'rgba(0,0,0,0.6)',
            'text-halo-width': 1.2,
        },
    },
    // ── Village / suburb labels ───────────────────────────
    {
        id: 'sat-label-village',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['in', 'class', 'village', 'suburb', 'neighbourhood'],
        minzoom: 11,
        layout: {
            'text-font': ['Open Sans Regular'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': ['interpolate', ['linear'], ['zoom'], 11, 9, 15, 13],
            'text-max-width': 7,
        },
        paint: {
            'text-color': 'rgba(255,255,255,0.65)',
            'text-halo-color': 'rgba(0,0,0,0.55)',
            'text-halo-width': 1,
        },
    },
    // ── Road labels (zoom 13+) ───────────────────────────
    {
        id: 'sat-label-road',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        minzoom: 13,
        layout: {
            'text-font': ['Open Sans Regular'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': ['interpolate', ['linear'], ['zoom'], 13, 9, 18, 12],
            'symbol-placement': 'line',
            'text-max-angle': 30,
            'text-rotation-alignment': 'map',
        },
        paint: {
            'text-color': 'rgba(255,255,255,0.6)',
            'text-halo-color': 'rgba(0,0,0,0.55)',
            'text-halo-width': 1,
        },
    },
    // ── POI labels (zoom 14+) ────────────────────────────
    {
        id: 'sat-label-poi',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'poi',
        minzoom: 14,
        layout: {
            'text-font': ['Open Sans Regular'],
            'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
            'text-size': 10,
            'text-offset': [0, 1.2],
            'text-anchor': 'top',
            'text-max-width': 7,
        },
        paint: {
            'text-color': 'rgba(255,255,255,0.55)',
            'text-halo-color': 'rgba(0,0,0,0.5)',
            'text-halo-width': 1,
        },
    },
] as unknown as LayerSpecification[];

export function basemapStyle(basemap: Basemap): string | StyleSpecification {
  if (basemap === "street") return "https://tiles.openfreemap.org/styles/liberty";
  return {
    version: 8,
    glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
    sources: {
      "esri-satellite": {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
      },
      openmaptiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
    },
    layers: [{ id: "esri-satellite-layer", type: "raster", source: "esri-satellite" }, ...VECTOR_LABEL_LAYERS],
  };
}
