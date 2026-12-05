import { readFile, writeFile } from "node:fs/promises";

/**
 * @summary Routed walking distance + minutes from each listing to its nearest T stop and to BU.
 * Syntax: top-level await + global fetch (Node 24) call the keyless FOSSGIS OSRM foot table service.
 * Logic: group listings by neighbourhood, and for each chunk send one table request whose sources are
 *   the listings and whose destinations are nearby transit stops plus BU; read real foot-network
 *   distance and duration, take the nearest stop per listing. Replaces the old straight-line guess.
 * Connection: reads src/data/listings-snapshot.json, backend/data/neighborhoods.json (transit amenities),
 *   backend/data/destinations.json (BU). Writes backend/data/routed-times.json, consumed by
 *   scripts/refresh-listing-evidence.mjs to fill commute.routedMin and nearby.tStop.walkMin.
 */

const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const [snap, mbta, dests] = await Promise.all([
  read("src/data/listings-snapshot.json"),
  read("backend/data/mbta-stations.json"), // citywide subway/light-rail/commuter-rail stations
  read("backend/data/destinations.json"),
]);

const OSRM = "https://routing.openstreetmap.de/routed-foot/table/v1/foot/";
const bu = dests.items.find((d) => d.id === "bu-charles-river");
const stops = mbta.stations.map((s) => ({ name: s.name, longitude: s.longitude, latitude: s.latitude }));
const homes = snap.homes;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Logic: pack coordinates "lon,lat;..." and ask for the sources->destinations matrix only.
async function table(sources, destinations) {
  const coords = [...sources, ...destinations].map((p) => `${p.lon},${p.lat}`).join(";");
  const si = sources.map((_, i) => i).join(";");
  const di = destinations.map((_, i) => i + sources.length).join(";");
  const url = `${OSRM}${coords}?sources=${si}&destinations=${di}&annotations=distance,duration`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const j = await res.json();
        if (j.code === "Ok") return j;
      }
    } catch {
      /* retry */
    }
    await sleep(1500);
  }
  return null;
}

const byId = {};
const byArea = {};
for (const h of homes) (byArea[h.area] ??= []).push(h);

let done = 0;
for (const [area, list] of Object.entries(byArea)) {
  for (let i = 0; i < list.length; i += 40) {
    const chunk = list.slice(i, i + 40);
    // Transit stops within ~1.2 km of this chunk, capped so the matrix stays small.
    const lons = chunk.map((h) => h.listing.longitude),
      lats = chunk.map((h) => h.listing.latitude);
    const pad = 0.012;
    const box = [Math.min(...lons) - pad, Math.min(...lats) - pad, Math.max(...lons) + pad, Math.max(...lats) + pad];
    let near = stops.filter((s) => s.longitude >= box[0] && s.longitude <= box[2] && s.latitude >= box[1] && s.latitude <= box[3]);
    if (near.length > 44) near = near.slice(0, 44);
    const sources = chunk.map((h) => ({ lon: h.listing.longitude, lat: h.listing.latitude }));
    const destinations = [...near.map((s) => ({ lon: s.longitude, lat: s.latitude, name: s.name })), { lon: bu.longitude, lat: bu.latitude, name: bu.name }];
    const j = await table(sources, destinations);
    done += chunk.length;
    process.stdout.write(`\r${area}: ${done}/${homes.length}`);
    if (!j) {
      for (const h of chunk) byId[h.id] = null;
      continue;
    }
    const buCol = destinations.length - 1;
    chunk.forEach((h, r) => {
      const dist = j.distances[r],
        dur = j.durations[r];
      // nearest stop = smallest routed distance among the stop columns
      let best = -1,
        bestD = Infinity;
      for (let c = 0; c < buCol; c++) if (dist[c] != null && dist[c] < bestD) (bestD = dist[c]), (best = c);
      byId[h.id] = {
        walkToNearestTStop:
          best >= 0 ? { name: destinations[best].name, distM: Math.round(bestD), walkMin: Math.round(dur[best] / 60) } : null,
        commuteToBU: dist[buCol] != null ? { destination: bu.name, distM: Math.round(dist[buCol]), walkMin: Math.round(dur[buCol] / 60), mode: "walk" } : null,
      };
    });
    await sleep(400);
  }
}

const out = {
  schemaVersion: 1,
  capturedAt: new Date().toISOString(),
  source: "FOSSGIS OSRM foot profile (OpenStreetMap)",
  sourceUrl: "https://routing.openstreetmap.de/",
  license: "Routing © OpenStreetMap contributors, ODbL 1.0",
  method: "Foot-network table service; nearest transit stop by routed distance, and routed walk to BU Charles River. Walk minutes are the router's foot duration.",
  destinationBU: { name: bu.name, longitude: bu.longitude, latitude: bu.latitude },
  count: Object.keys(byId).length,
  routed: Object.values(byId).filter(Boolean).length,
  byId,
};
await writeFile("backend/data/routed-times.json", JSON.stringify(out, null, 2) + "\n");
console.log(`\nrouted ${out.routed}/${out.count} listings → backend/data/routed-times.json`);
