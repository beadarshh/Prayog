"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { MapPoint } from "./SiteMap";
import indiaBoundary from "./indiaBoundary.json";

// A plain picture map for browsers where MapLibre cannot start because WebGL is off. Satellite pictures only: Esri's
// ready-made street pictures have their own border lines drawn in, and only the India boundary may show here.

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 17;
const PADDING = 60;
// The outline is drawn in a square of this many units that covers the whole world.
const UNITS = 1000;

type XY = { x: number; y: number };
type View = { centre: XY; zoom: number };

// Web Mercator, with the whole world from 0 to 1 in both directions.
const project = (lng: number, lat: number): XY => {
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
};

const outline = (indiaBoundary as unknown as { features: { geometry: { coordinates: number[][][][] } }[] }).features
  .flatMap((f) => f.geometry.coordinates.flat())
  .map((ring) => `M${ring.map(([lng, lat]) => { const p = project(lng, lat); return `${(p.x * UNITS).toFixed(4)} ${(p.y * UNITS).toFixed(4)}`; }).join("L")}Z`)
  .join("");

function fit(points: XY[], width: number, height: number, pointZoom: number): View {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let zoom = Math.min(pointZoom, MAX_ZOOM);
  while (zoom > MIN_ZOOM && ((x1 - x0) * TILE * 2 ** zoom > width - 2 * PADDING || (y1 - y0) * TILE * 2 ** zoom > height - 2 * PADDING)) zoom--;
  return { centre: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, zoom };
}

const buttonClass = "flex h-[29px] w-[29px] items-center justify-center bg-white text-lg font-bold text-gray-800 hover:bg-gray-100 disabled:opacity-40";

export default function SimpleMap({ points, pointZoom, onPointClick }: { points: MapPoint[]; pointZoom: number; onPointClick?: (id: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<XY | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  // Where the visitor has moved the map to. Until then the map shows all the dots.
  const [moved, setMoved] = useState<View | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const resizer = new ResizeObserver(() => setSize({ width: box.clientWidth, height: box.clientHeight }));
    resizer.observe(box);
    return () => resizer.disconnect();
  }, []);

  const { width, height } = size;
  const dots = useMemo(() => points.map((p) => ({ ...p, at: project(p.lng, p.lat) })), [points]);
  const view = moved ?? fit(dots.map((d) => d.at), width, height, pointZoom);
  const world = TILE * 2 ** view.zoom;
  const left = view.centre.x * world - width / 2;
  const top = view.centre.y * world - height / 2;

  const tiles: { x: number; y: number }[] = [];
  if (width && height) {
    const last = 2 ** view.zoom - 1;
    for (let y = Math.max(0, Math.floor(top / TILE)); y <= Math.min(last, Math.floor((top + height) / TILE)); y++) {
      for (let x = Math.max(0, Math.floor(left / TILE)); x <= Math.min(last, Math.floor((left + width) / TILE)); x++) tiles.push({ x, y });
    }
  }

  const zoomBy = (step: number) => setMoved({ ...view, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom + step)) });

  const onPointerMove = (e: PointerEvent) => {
    const from = dragRef.current;
    if (!from) return;
    dragRef.current = { x: e.clientX, y: e.clientY };
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    setMoved({ zoom: view.zoom, centre: { x: clamp(view.centre.x - (e.clientX - from.x) / world), y: clamp(view.centre.y - (e.clientY - from.y) / world) } });
  };
  const endDrag = () => {
    dragRef.current = null;
  };

  return (
    <div ref={boxRef} role="region" aria-label="Map" className="relative h-full w-full select-none overflow-hidden rounded bg-surface-alt">
      <div
        className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {tiles.map(({ x, y }) => (
          // eslint-disable-next-line @next/next/no-img-element -- map tiles are already the right size
          <img
            key={`${view.zoom}/${y}/${x}`}
            src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${view.zoom}/${y}/${x}`}
            alt=""
            draggable={false}
            className="absolute max-w-none"
            style={{ width: TILE, height: TILE, left: x * TILE - left, top: y * TILE - top }}
          />
        ))}
        {width > 0 && view.zoom <= 12 && (
          <svg className="absolute inset-0" width={width} height={height} viewBox={[left, top, width, height].map((v) => (v / world) * UNITS).join(" ")} aria-hidden="true">
            <path d={outline} fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </div>

      {width > 0 &&
        dots.map((d) => {
          const place = { left: d.at.x * world - left, top: d.at.y * world - top };
          const dot = "absolute h-[21px] w-[21px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-white bg-[#0262af]";
          return onPointClick ? (
            <button key={d.id} type="button" title={d.name} aria-label={d.name} onClick={() => onPointClick(d.id)} className={`${dot} cursor-pointer`} style={place} />
          ) : (
            <span key={d.id} role="img" title={d.name} aria-label={d.name} className={dot} style={place} />
          );
        })}

      <div className="absolute right-[10px] top-[10px] flex flex-col gap-2">
        <div className="divide-y divide-gray-300 overflow-hidden rounded shadow">
          <button type="button" aria-label="Zoom in" title="Zoom in" disabled={view.zoom >= MAX_ZOOM} onClick={() => zoomBy(1)} className={buttonClass}>+</button>
          <button type="button" aria-label="Zoom out" title="Zoom out" disabled={view.zoom <= MIN_ZOOM} onClick={() => zoomBy(-1)} className={buttonClass}>−</button>
        </div>
        <button type="button" aria-label="Recenter the map on the site" title="Recenter" onClick={() => setMoved(null)} className={`${buttonClass} rounded shadow`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        </button>
      </div>
      {/* This map cannot be turned, so north is always up and there is nothing to reset. */}
      <span role="img" aria-label="North is up" title="North is up" className="absolute left-[10px] top-[10px] rounded bg-white px-2 py-1 text-xs font-bold text-gray-900 shadow">
        ↑ N
      </span>
      <p className="absolute bottom-0 right-0 bg-white/80 px-1.5 text-[11px] text-gray-800">Imagery © Esri, Maxar, Earthstar Geographics</p>
    </div>
  );
}
