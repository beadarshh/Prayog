import type { LayerSpecification, StyleSpecification, SymbolLayerSpecification } from "maplibre-gl";
import { simplify } from "@turf/turf";
import indiaBoundary from "./indiaBoundary.json";
import stateNames from "./indiaStateNames.json";

// Default: OpenFreeMap's Liberty style (OpenStreetMap data), free with no key. Satellite: Esri World Imagery with labels
// and roads from OpenFreeMap, copied from UDAI's src/lib/satellite-style.ts. On both, only India is named and marked.

export type Basemap = "street" | "satellite";

// Esri serves no sharper imagery than this in many places, so the satellite view stops here. The street map is drawn
// enlarged past its data, so it is stopped before it becomes bare.
export const maxZoomFor = (basemap: Basemap) => (basemap === "satellite" ? 17.4 : 18);

// The neighbouring countries are left unnamed and unmarked: names and state lines are drawn only inside India, and no
// country border is drawn but India's own outline (added by SiteMap). Sea and river names stay.
// Labels are tested against a lighter copy of the outline (about 2 km of detail): the full one takes seconds per tile.
const INDIA = simplify(indiaBoundary.features[0].geometry as GeoJSON.MultiPolygon, { tolerance: 0.02 });
const INDIA_ONLY = ["boundary", "place", "poi", "aerodrome_label", "transportation_name"];
// Country borders, and the tiles' State lines, which SiteMap draws from its own India-only file instead.
const HIDDEN = ["boundary_2", "boundary_disputed", "boundary_3"];
// The tiles name only a few States from far out, so their State layer is replaced by our own list of every State and
// Union Territory, in the same style and font.
const STATE_NAMES = ["label_state", "sat-label-state"];

function stateLabels(layer: LayerSpecification): LayerSpecification {
  const { layout, paint } = layer as SymbolLayerSpecification;
  return {
    id: layer.id,
    type: "symbol",
    source: "india-state-names",
    minzoom: 3,
    maxzoom: 8,
    layout: {
      ...layout,
      "text-field": ["get", "name"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 3, 8, 5, 11, 7, 14],
      "text-letter-spacing": 0,
      "text-max-width": 7,
      // Every name is shown, however crowded; a city name that would print over one is left out.
      "text-allow-overlap": true,
    },
    paint,
  };
}

export function indiaOnly(style: StyleSpecification): StyleSpecification {
  const kept = style.layers.filter((l) => !HIDDEN.includes(l.id));
  const others = kept
    .filter((l) => !STATE_NAMES.includes(l.id))
    .map((l) => {
      if (!("source-layer" in l) || !INDIA_ONLY.includes(l["source-layer"] as string)) return l;
      const within = ["within", INDIA];
      return { ...l, filter: l.filter ? ["all", l.filter, within] : within } as LayerSpecification;
    });
  return {
    ...style,
    sources: { ...style.sources, "india-state-names": { type: "geojson", data: stateNames as GeoJSON.FeatureCollection } },
    // Last, so that they are placed before any other name.
    layers: [...others, ...kept.filter((l) => STATE_NAMES.includes(l.id)).map(stateLabels)],
  };
}

// Vector label layers rendered on top of satellite imagery.
// These are standard OpenMapTiles-schema layers styled for
// high contrast on dark satellite backgrounds.
const VECTOR_LABEL_LAYERS = [
    // ── Major roads (visible from zoom 10) ────────────────
    {
        id: 'sat-road-major',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], true, false],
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
        filter: ['==', ['get', 'class'], 'country'],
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
        filter: ['==', ['get', 'class'], 'state'],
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
        filter: ['==', ['get', 'class'], 'city'],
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
        filter: ['==', ['get', 'class'], 'town'],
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
        filter: ['match', ['get', 'class'], ['village', 'suburb', 'neighbourhood'], true, false],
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
