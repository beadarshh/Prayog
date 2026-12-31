// Builds src/components/map/indiaStates.json: the State boundaries inside India, taken from the OpenFreeMap tiles
// (OpenStreetMap data). The tiles join many boundaries into one feature that runs into the neighbours, so the map
// cannot filter them itself. Run again with: node scripts/make-india-states.mjs
import fs from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import * as turf from "@turf/turf";

const ZOOM = 6;
const india = turf.simplify(JSON.parse(fs.readFileSync("src/components/map/indiaBoundary.json", "utf8")).features[0].geometry, { tolerance: 0.01 });
const template = (await (await fetch("https://tiles.openfreemap.org/planet")).json()).tiles[0];
const tileX = (lng) => Math.floor(((lng + 180) / 360) * 2 ** ZOOM);
const tileY = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** ZOOM);

const lines = [];
for (let x = tileX(68); x <= tileX(98); x++) {
  for (let y = tileY(37.5); y <= tileY(6); y++) {
    const reply = await fetch(template.replace("{z}", ZOOM).replace("{x}", x).replace("{y}", y));
    if (!reply.ok) throw new Error(`Tile ${x}/${y}: ${reply.status}`);
    const layer = new VectorTile(new PbfReader(new Uint8Array(await reply.arrayBuffer()))).layers.boundary;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const feature = layer.feature(i);
      const p = feature.properties;
      if (p.admin_level !== 4 || p.maritime === 1 || p.disputed === 1 || p.claimed_by) continue;
      const scale = 2 ** ZOOM * layer.extent;
      for (const ring of feature.loadGeometry()) {
        let run = [];
        const end = () => {
          if (run.length > 1) lines.push(run);
          run = [];
        };
        for (const point of ring) {
          // Points past the tile's edge repeat the next tile's.
          const inTile = point.x >= 0 && point.x <= layer.extent && point.y >= 0 && point.y <= layer.extent;
          const lng = ((x * layer.extent + point.x) / scale) * 360 - 180;
          const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y * layer.extent + point.y)) / scale))) * 180) / Math.PI;
          if (inTile && turf.booleanPointInPolygon([lng, lat], india)) run.push([+lng.toFixed(4), +lat.toFixed(4)]);
          else end();
        }
        end();
      }
    }
  }
}

const states = turf.simplify({ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: lines } }, { tolerance: 0.008 });
fs.writeFileSync("src/components/map/indiaStates.json", JSON.stringify(states) + "\n");
console.log(`${lines.length} lines`);
