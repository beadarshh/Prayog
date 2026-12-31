"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap, MapMouseEvent, StyleSpecification } from "maplibre-gl";
import type { Feature, FeatureCollection, Point } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { useMapFrame } from "./MapFrame";
import { basemapStyle, indiaOnly, maxZoomFor, type Basemap } from "./basemaps";
import indiaBoundary from "./indiaBoundary.json";
import indiaStates from "./indiaStates.json";
import { boundsOf, kindInfo, ITEM_KINDS, type ItemGeometry, type PolygonGeometry } from "@/lib/site-model";

// A map where an owner marks the site: boundary, flying area, pads and items. Click to draw; the finished
// shape is handed back through onFinish. This follows the marking tools of the UDAI project (polygon drawing
// that closes on the first point), kept small for the portal.

export type DrawTool = {
  id: string;
  target: "boundary" | "area" | "item" | "flight";
  itemKey?: string;
  shape: "polygon" | "rectangle" | "point";
  label: string;
};

export type MapItem = {
  key: string;
  kind: string;
  mode: string;
  name: string;
  geometry: ItemGeometry | null;
  bad: boolean;
  /** Drawn larger, for the things a booking has chosen. */
  chosen?: boolean;
};

export type MapTarget = { lng: number; lat: number; zoom: number; stamp: number };

// A site (or any place) shown as a dot, for the maps that list many sites.
export type MapPoint = { id: string; lng: number; lat: number; name: string };

// Drawing is optional: the same map also shows a site read-only, with airspace zones, or many sites as dots.
type Props = {
  boundary: PolygonGeometry | null;
  area: PolygonGeometry | null;
  /** The part of the flying area an operator has marked for a booking. */
  flightArea?: PolygonGeometry | null;
  items: MapItem[];
  tool?: DrawTool | null;
  onFinish?: (tool: DrawTool, geometry: PolygonGeometry | Point) => void;
  onCancel?: () => void;
  selectedKey?: string | null;
  onSelect?: (key: string | null) => void;
  basemap: "street" | "satellite";
  target?: MapTarget | null;
  fitStamp: number;
  /** Airspace volumes: features with a "zone" (red or yellow) and a "name". */
  zones?: FeatureCollection | null;
  points?: MapPoint[];
  onPointClick?: (id: string) => void;
  /** How close to zoom when the dots are all at one place. */
  pointZoom?: number;
};

type LngLat = [number, number];

// India with a wide margin around it. The map is a wide, short box, so a tight limit would stop it zooming out far
// enough to show the whole country; the limit is only there to keep the map from being dragged far away.
const INDIA_BOUNDS: [LngLat, LngLat] = [
  [10, -30],
  [150, 60],
];
const INDIA_VIEW: [LngLat, LngLat] = [
  [68, 6],
  [98, 37.5],
];

// The bundler cannot find MapLibre's worker by itself, so it is served from /public (see scripts/copy-map-worker.mjs).
maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

// What the map shows before any background has downloaded: a plain sheet, with India's outline added on top.
const BLANK_STYLE: StyleSpecification = { version: 8, sources: {}, layers: [{ id: "blank", type: "background", paint: { "background-color": "#eef1f4" } }] };

// The sources this file adds itself. They and their layers are kept when the background changes.
const OWN_SOURCES = ["india-states", "india-boundary", "airspace-zones", "site-points", "site-boundary", "site-area", "flight-area", "site-items", "site-draft"];

// Swaps the background in place: the old picture, the outline and the site stay on screen until the new one is here.
const showBasemap = (map: MapLibreMap, basemap: Basemap) => {
  map.setMaxZoom(maxZoomFor(basemap));
  map.setStyle(basemapStyle(basemap), {
    diff: true,
    transformStyle: (previous, style) => {
      const next = indiaOnly(style);
      if (!previous) return next;
      const sources = { ...next.sources };
      for (const id of OWN_SOURCES) if (previous.sources[id]) sources[id] = previous.sources[id];
      const own = previous.layers.filter((l) => "source" in l && OWN_SOURCES.includes(l.source as string));
      return { ...next, sources, layers: [...next.layers, ...own] };
    },
  });
};

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

// The first feature under the pointer. The pointer can move before the layers are on the map, and MapLibre
// reports an error for a layer it does not have, so only the layers that exist are asked for.
const featureAt = (map: MapLibreMap, point: MapMouseEvent["point"], ...layers: string[]) =>
  map.queryRenderedFeatures(point, { layers: layers.filter((id) => map.getLayer(id)) })[0];

const colourExpression = [
  "match",
  ["get", "kind"],
  ...ITEM_KINDS.flatMap((k) => [k.kind, k.colour]),
  "#64748b",
] as unknown as string;

function rectangle(a: LngLat, b: LngLat): PolygonGeometry {
  const [x0, y0] = a;
  const [x1, y1] = b;
  return { type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] };
}

export default function SiteMap(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const propsRef = useRef(props);
  const draftRef = useRef<LngLat[]>([]);
  const cursorRef = useRef<LngLat | null>(null);
  // How many corners are drawn so far. Tied to the tool, so a new tool starts again at zero.
  const [draftState, setDraftState] = useState<{ toolId: string | null; count: number }>({ toolId: null, count: 0 });
  const draftCount = draftState.toolId === (props.tool?.id ?? null) ? draftState.count : 0;
  const setCount = useCallback((count: number) => setDraftState({ toolId: propsRef.current.tool?.id ?? null, count }), []);

  useEffect(() => {
    propsRef.current = props;
  });

  // Push the current shapes into the map's data sources.
  const syncData = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("site-boundary")) return;
    const p = propsRef.current;

    const one = (g: PolygonGeometry | null): FeatureCollection => ({
      type: "FeatureCollection",
      features: g ? [{ type: "Feature", properties: {}, geometry: g }] : [],
    });
    (map.getSource("airspace-zones") as GeoJSONSource | undefined)?.setData(p.zones ?? EMPTY);
    (map.getSource("site-points") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: (p.points ?? []).map((pt) => ({
        type: "Feature",
        properties: { id: pt.id, name: pt.name },
        geometry: { type: "Point", coordinates: [pt.lng, pt.lat] },
      })),
    });
    (map.getSource("site-boundary") as GeoJSONSource).setData(one(p.boundary));
    (map.getSource("site-area") as GeoJSONSource).setData(one(p.area));
    (map.getSource("flight-area") as GeoJSONSource).setData(one(p.flightArea ?? null));

    const features: Feature[] = p.items
      .filter((i) => i.geometry)
      .map((i) => ({
        type: "Feature",
        properties: { key: i.key, kind: i.kind, mode: i.mode, name: i.name, bad: i.bad, selected: i.key === p.selectedKey || Boolean(i.chosen) },
        geometry: i.geometry!,
      }));
    (map.getSource("site-items") as GeoJSONSource).setData({ type: "FeatureCollection", features });

    // The shape being drawn.
    const draft = draftRef.current;
    const cursor = cursorRef.current;
    const tool = p.tool;
    const draftFeatures: Feature[] = [];
    if (tool && draft.length > 0) {
      if (tool.shape === "rectangle") {
        const end = cursor ?? draft[0];
        draftFeatures.push({ type: "Feature", properties: {}, geometry: rectangle(draft[0], end) });
      } else if (tool.shape === "polygon") {
        const line = cursor ? [...draft, cursor] : draft;
        if (line.length >= 3) {
          draftFeatures.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...line, line[0]]] } });
        }
        if (line.length >= 2) draftFeatures.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } });
      }
      draft.forEach((pt, index) =>
        draftFeatures.push({ type: "Feature", properties: { first: index === 0 }, geometry: { type: "Point", coordinates: pt } })
      );
    }
    (map.getSource("site-draft") as GeoJSONSource).setData({ type: "FeatureCollection", features: draftFeatures });
  }, []);

  const addLayers = useCallback(() => {
    const map = mapRef.current;
    if (!map || map.getSource("site-boundary")) return;

    map.addSource("site-points", { type: "geojson", data: EMPTY });
    map.addSource("site-boundary", { type: "geojson", data: EMPTY });
    map.addSource("site-area", { type: "geojson", data: EMPTY });
    map.addSource("flight-area", { type: "geojson", data: EMPTY });
    map.addSource("site-items", { type: "geojson", data: EMPTY });
    map.addSource("site-draft", { type: "geojson", data: EMPTY });

    // India's national boundary, over the street and satellite maps alike. The same file and line as UDAI's
    // IndiaBoundary.tsx, with fixed colours so it looks the same in light and dark. The file is built into the
    // map's own code, so there is nothing more to download before it can be drawn.
    // State lines, inside India only (see scripts/make-india-states.mjs).
    map.addSource("india-states", { type: "geojson", data: indiaStates as unknown as FeatureCollection });
    map.addLayer({ id: "india-states-line", type: "line", source: "india-states", paint: { "line-color": "#8b8794", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.7, 10, 1.6], "line-dasharray": [3, 2] } });
    map.addSource("india-boundary", { type: "geojson", data: indiaBoundary as unknown as FeatureCollection });
    map.addLayer({ id: "india-boundary-glow", type: "line", source: "india-boundary", paint: { "line-color": "#595A5A", "line-width": 4, "line-opacity": 0.18, "line-blur": 4 } });
    map.addLayer({ id: "india-boundary-line", type: "line", source: "india-boundary", paint: { "line-color": "#595A5A", "line-width": 1.5, "line-opacity": 0.85 } });

    // Airspace sits underneath the site. Only a map that is given zones has these layers.
    if (propsRef.current.zones !== undefined) {
      const zoneColour = ["match", ["get", "zone"], "red", "#dc2626", "yellow", "#eab308", "#64748b"] as unknown as string;
      map.addSource("airspace-zones", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "zones-fill", type: "fill", source: "airspace-zones", paint: { "fill-color": zoneColour, "fill-opacity": 0.2 } });
      map.addLayer({ id: "zones-line", type: "line", source: "airspace-zones", paint: { "line-color": zoneColour, "line-width": 1.5, "line-opacity": 0.85 } });
    }

    map.addLayer({ id: "boundary-fill", type: "fill", source: "site-boundary", paint: { "fill-color": "#0262af", "fill-opacity": 0.08 } });
    map.addLayer({ id: "boundary-line", type: "line", source: "site-boundary", paint: { "line-color": "#0262af", "line-width": 3 } });
    map.addLayer({ id: "area-fill", type: "fill", source: "site-area", paint: { "fill-color": "#16a34a", "fill-opacity": 0.18 } });
    map.addLayer({ id: "area-line", type: "line", source: "site-area", paint: { "line-color": "#15803d", "line-width": 2.5, "line-dasharray": [2, 1.5] } });

    map.addLayer({ id: "flight-fill", type: "fill", source: "flight-area", paint: { "fill-color": "#9333ea", "fill-opacity": 0.22 } });
    map.addLayer({ id: "flight-line", type: "line", source: "flight-area", paint: { "line-color": "#7e22ce", "line-width": 3 } });

    map.addLayer({
      id: "items-fill",
      type: "fill",
      source: "site-items",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: {
        "fill-color": ["case", ["get", "bad"], "#dc2626", colourExpression],
        "fill-opacity": ["case", ["==", ["get", "mode"], "brought_in"], 0.22, 0.45],
      },
    });
    map.addLayer({
      id: "items-outline",
      type: "line",
      source: "site-items",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: {
        "line-color": ["case", ["get", "bad"], "#dc2626", colourExpression],
        "line-width": ["case", ["get", "selected"], 4, 2],
        "line-dasharray": [2, 1],
      },
    });
    map.addLayer({
      id: "items-points",
      type: "circle",
      source: "site-items",
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": ["case", ["get", "selected"], 11, 8],
        "circle-color": ["case", ["get", "bad"], "#dc2626", colourExpression],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["case", ["get", "selected"], 4, 2.5],
      },
    });

    map.addLayer({
      id: "site-points-layer",
      type: "circle",
      source: "site-points",
      paint: { "circle-radius": 8, "circle-color": "#0262af", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2.5 },
    });

    map.addLayer({ id: "draft-fill", type: "fill", source: "site-draft", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#f59e0b", "fill-opacity": 0.2 } });
    map.addLayer({ id: "draft-line", type: "line", source: "site-draft", filter: ["any", ["==", ["geometry-type"], "LineString"], ["==", ["geometry-type"], "Polygon"]], paint: { "line-color": "#d97706", "line-width": 2.5 } });
    map.addLayer({
      id: "draft-points",
      type: "circle",
      source: "site-draft",
      filter: ["==", ["geometry-type"], "Point"],
      paint: { "circle-radius": ["case", ["get", "first"], 7, 5], "circle-color": ["case", ["get", "first"], "#16a34a", "#d97706"], "circle-stroke-color": "#fff", "circle-stroke-width": 2 },
    });
    syncData();
  }, [syncData]);

  const finish = useCallback((geometry: PolygonGeometry | Point) => {
    const p = propsRef.current;
    if (!p.tool) return;
    draftRef.current = [];
    cursorRef.current = null;
    setCount(0);
    p.onFinish?.(p.tool, geometry);
  }, [setCount]);

  const finishPolygon = useCallback(() => {
    const pts = draftRef.current;
    if (pts.length < 3) return;
    finish({ type: "Polygon", coordinates: [[...pts, pts[0]]] });
  }, [finish]);

  const undo = useCallback(() => {
    draftRef.current = draftRef.current.slice(0, -1);
    setCount(draftRef.current.length);
    syncData();
  }, [syncData, setCount]);

  const cancel = useCallback(() => {
    draftRef.current = [];
    cursorRef.current = null;
    setCount(0);
    syncData();
    propsRef.current.onCancel?.();
  }, [syncData, setCount]);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BLANK_STYLE,
      bounds: INDIA_VIEW,
      maxBounds: INDIA_BOUNDS,
      minZoom: 2,
      renderWorldCopies: false,
      attributionControl: { compact: true },
      doubleClickZoom: false,
      locale: { "NavigationControl.ResetBearing": "Set north to the top" },
    });
    mapRef.current = map;
    // Zoom, and the north button: its needle turns with the map, and a click puts north back at the top and the map flat.
    map.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");

    // Keep the map the right size when its box changes, for example when it is expanded to the whole window.
    const resizer = new ResizeObserver(() => map.resize());
    resizer.observe(containerRef.current);

    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
    popupRef.current = popup;

    map.on("style.load", () => {
      addLayers();
    });
    // Only once the outline is on the map is the background asked for.
    map.once("style.load", () => showBasemap(map, propsRef.current.basemap));

    map.on("click", (e: MapMouseEvent) => {
      const p = propsRef.current;
      const here: LngLat = [e.lngLat.lng, e.lngLat.lat];

      if (!p.tool) {
        const dot = featureAt(map, e.point, "site-points-layer");
        if (dot) {
          p.onPointClick?.(String(dot.properties?.id));
          return;
        }
        const hit = featureAt(map, e.point, "items-points", "items-fill");
        p.onSelect?.(hit ? String(hit.properties?.key) : null);
        return;
      }

      if (p.tool.shape === "point") {
        finish({ type: "Point", coordinates: here });
        return;
      }
      if (p.tool.shape === "rectangle") {
        if (draftRef.current.length === 0) {
          draftRef.current = [here];
          setCount(1);
          syncData();
        } else {
          finish(rectangle(draftRef.current[0], here));
        }
        return;
      }
      // Polygon: clicking the first point again closes the shape.
      const pts = draftRef.current;
      if (pts.length >= 3) {
        const a = map.project(pts[0]);
        if (Math.hypot(a.x - e.point.x, a.y - e.point.y) < 14) {
          finish({ type: "Polygon", coordinates: [[...pts, pts[0]]] });
          return;
        }
      }
      draftRef.current = [...pts, here];
      setCount(draftRef.current.length);
      syncData();
    });

    map.on("mousemove", (e: MapMouseEvent) => {
      const p = propsRef.current;
      if (p.tool) {
        map.getCanvas().style.cursor = "crosshair";
        popup.remove();
        if (draftRef.current.length > 0 && p.tool.shape !== "point") {
          cursorRef.current = [e.lngLat.lng, e.lngLat.lat];
          syncData();
        }
        return;
      }
      const dot = featureAt(map, e.point, "site-points-layer");
      const hit = featureAt(map, e.point, "items-points", "items-fill");
      const zone = featureAt(map, e.point, "zones-fill");
      map.getCanvas().style.cursor = dot || hit ? "pointer" : "";
      if (dot) {
        popup.setLngLat(e.lngLat).setText(String(dot.properties?.name)).addTo(map);
      } else if (hit) {
        const kind = kindInfo(String(hit.properties?.kind)).label;
        const name = String(hit.properties?.name || kind);
        popup.setLngLat(e.lngLat).setText(`${name} (${kind})`).addTo(map);
      } else if (zone) {
        popup.setLngLat(e.lngLat).setText(`${String(zone.properties?.name)}: ${String(zone.properties?.zone)} zone`).addTo(map);
      } else {
        popup.remove();
      }
    });

    return () => {
      resizer.disconnect();
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [addLayers, finish, syncData, setCount]);

  // Re-draw whenever the data changes.
  useEffect(() => {
    syncData();
  }, [props.boundary, props.area, props.flightArea, props.items, props.selectedKey, props.tool, props.zones, props.points, syncData]);

  // A new tool starts with an empty drawing.
  useEffect(() => {
    draftRef.current = [];
    cursorRef.current = null;
  }, [props.tool?.id]);

  // Change the basemap in place.
  const lastBasemap = useRef(props.basemap);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lastBasemap.current === props.basemap) return;
    lastBasemap.current = props.basemap;
    showBasemap(map, props.basemap);
  }, [props.basemap]);

  // Show the whole site, or all the sites on the map, or India when there is nothing to show.
  const recenter = useCallback((animate: boolean) => {
    const map = mapRef.current;
    if (!map) return;
    const { boundary: b, points } = propsRef.current;
    const duration = animate ? 600 : 0;
    if (b) {
      map.fitBounds(boundsOf(b), { padding: 70, maxZoom: 17, duration });
    } else if (points && points.length > 0) {
      const lngs = points.map((pt) => pt.lng);
      const lats = points.map((pt) => pt.lat);
      map.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)], { padding: 60, maxZoom: propsRef.current.pointZoom ?? 9, duration });
    } else {
      map.fitBounds(INDIA_VIEW, { padding: 10, duration });
    }
  }, []);

  useEffect(() => {
    // Only fit when there is something to fit; an empty map keeps the view of India it started with.
    const { boundary: b, points } = propsRef.current;
    if (b || (points && points.length > 0)) recenter(false);
  }, [props.fitStamp, props.points?.length, recenter]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && props.target) map.flyTo({ center: [props.target.lng, props.target.lat], zoom: props.target.zoom, duration: 1200 });
  }, [props.target]);

  // Enter finishes a polygon; Escape cancels the drawing.
  useEffect(() => {
    if (!props.tool) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
      if (e.key === "Enter" && props.tool?.shape === "polygon") finishPolygon();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.tool, cancel, finishPolygon]);

  const frame = useMapFrame();
  const tool = props.tool;
  const hint =
    tool?.shape === "point"
      ? "Click the map to place it."
      : tool?.shape === "rectangle"
        ? draftCount === 0
          ? "Click one corner, then the opposite corner."
          : "Click the opposite corner."
        : draftCount < 3
          ? "Click to add corners (at least 3)."
          : "Click the green point or press Finish to close the shape.";

  return (
    <div className="relative h-full min-h-[24rem] w-full overflow-hidden rounded [&_.maplibregl-ctrl-top-right]:top-[39px]!">
      {/* MapLibre makes this element position: relative, so it needs a real height of its own. */}
      <div ref={containerRef} className="h-full min-h-[24rem] w-full" />
      <button
        type="button"
        onClick={() => recenter(true)}
        aria-label="Recenter the map on the site"
        title="Recenter"
        className="absolute right-[10px] top-[10px] z-10 flex h-[29px] w-[29px] items-center justify-center rounded bg-white text-gray-800 shadow hover:bg-gray-100"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="3" fill="currentColor" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      </button>
      <div className="absolute right-[3.1rem] top-[10px] z-10 flex gap-2">
      {frame && (
        <button
          type="button"
          onClick={frame.toggle}
          aria-label={frame.expanded ? "Close the full window map" : "Expand the map to the full window"}
          title={frame.expanded ? "Close" : "Expand"}
          className="flex h-[29px] w-[29px] items-center justify-center rounded bg-white text-gray-900 shadow hover:bg-gray-100"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            {frame.expanded ? <path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6" /> : <path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" />}
          </svg>
        </button>
      )}
      </div>
      {tool && (
        <div className="absolute left-3 top-3 z-10 max-w-[calc(100%-5rem)] rounded bg-white/95 p-3 text-xs text-gray-900 shadow-lg">
          <p className="font-bold">{tool.label}</p>
          <p className="mt-0.5 text-gray-700">{hint}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {tool.shape === "polygon" && (
              <button type="button" onClick={finishPolygon} disabled={draftCount < 3} className="rounded bg-t23-blue px-2.5 py-1 font-semibold text-white disabled:opacity-40">
                Finish
              </button>
            )}
            {tool.shape !== "point" && (
              <button type="button" onClick={undo} disabled={draftCount === 0} className="rounded border border-gray-300 px-2.5 py-1 font-semibold disabled:opacity-40">
                Undo
              </button>
            )}
            <button type="button" onClick={cancel} className="rounded border border-gray-300 px-2.5 py-1 font-semibold">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
