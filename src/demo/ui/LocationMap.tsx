"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { catchError } from "next/error";
import SiteMapDynamic from "@/components/map/SiteMapDynamic";
import MapFrame, { mapBoxClass } from "@/components/map/MapFrame";
import { BasemapSwitch } from "@/components/map/MapControls";
import type { Site } from "../data";
import { siteLabel, slug } from "../logic";

// Approximate positions of the demo sites, used until a site has its own coordinates ("latitude, longitude").
const APPROXIMATE: Record<string, string> = {
  "FTC-01": "13.265, 77.79",
  "FTC-02": "22.84, 69.72",
  "FTC-03": "30.1, 78.3",
  "FTC-04": "26.95, 70.85",
  "FTC-05": "28.57, 77.32",
  "CTL-01": "12.97, 77.59",
};

function pointOf(site: Site) {
  const [lat, lng] = (site.coordinates || APPROXIMATE[site.code] || "").split(",").map((v) => Number.parseFloat(v));
  return Number.isFinite(lat) && Number.isFinite(lng) ? { id: slug(site.code), lat, lng, name: siteLabel(site) } : null;
}

const Unavailable = () => <p role="status" className="flex h-28 items-center justify-center rounded bg-surface-alt text-sm text-muted">Map not available</p>;

type Props = { sites: Site[]; openOnClick?: boolean };

const POINT_ZOOM = 13;
const pointsOf = (sites: Site[]) => sites.map(pointOf).filter((p) => p !== null);
const openSite = (id: string) => window.open(`/sites/${id}`, "_blank", "noopener");

// Only downloaded when it is needed.
const SimpleMap = dynamic(() => import("@/components/map/SimpleMap"), { ssr: false });

// If even the simple map fails, a message takes its place and the rest of the page stays.
const SimpleMapBoundary = catchError(function SimpleMapFailed() {
  return <Unavailable />;
});

// A map that cannot start (no WebGL, or its code did not load) is replaced by a simple picture map.
const MapBoundary = catchError(function MapFailed({ sites, openOnClick }: Props) {
  const points = pointsOf(sites);
  if (!points.length) return <Unavailable />;
  return (
    <SimpleMapBoundary>
      <p className="mb-3 text-xs text-muted">
        Simple map. For the full map, turn on graphics acceleration in your browser settings and restart the browser.
        {sites.some((s) => !s.coordinates) && " Approximate location."}
      </p>
      <div className="h-[26rem]">
        <SimpleMap key={points.map((p) => p.id).join()} points={points} pointZoom={POINT_ZOOM} onPointClick={openOnClick ? openSite : undefined} />
      </div>
    </SimpleMapBoundary>
  );
});

// One or more Test Sites on a map, with a street and satellite switch. Clicking a dot in a list of sites opens that site.
export default function LocationMap(props: Props) {
  return (
    <MapBoundary {...props}>
      <SitesOnMap {...props} />
    </MapBoundary>
  );
}

function SitesOnMap({ sites, openOnClick = false }: Props) {
  const [basemap, setBasemap] = useState<"street" | "satellite">("street");
  const points = pointsOf(sites);
  if (!points.length) return <Unavailable />;
  return (
    <MapFrame title="Site map">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <BasemapSwitch value={basemap} onChange={setBasemap} />
        {sites.some((s) => !s.coordinates) && <p className="text-xs text-muted">Approximate location</p>}
      </div>
      <div className={`h-[26rem] ${mapBoxClass}`}>
        <SiteMapDynamic
          boundary={null}
          area={null}
          items={[]}
          basemap={basemap}
          points={points}
          pointZoom={POINT_ZOOM}
          onPointClick={openOnClick ? openSite : undefined}
          fitStamp={1}
        />
      </div>
    </MapFrame>
  );
}
