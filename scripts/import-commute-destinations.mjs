import { readFile, writeFile } from "node:fs/promises";

/**
 * @summary Routed walking AND cycling distance + minutes from each listing to all 7 commute
 *   destinations (BU, BU Medical, Northeastern, Longwood, Downtown Crossing, Harvard Sq, MIT).
 * Syntax: top-level await + global fetch (Node 24) call the keyless FOSSGIS OSRM table service,
 *   once per profile ("foot", "bike"); `??=` creates a nested object only when it is missing.
 * Logic: send listings in chunks of 80 as sources with the 7 destinations; read network distance
 *   and duration per pair. Results are MERGED into backend/data/routed-times.json under a new
 *   `destinations` key per listing, so the existing walkToNearestTStop / commuteToBU fields written
 *   by scripts/import-commute.mjs stay untouched (add, don't rename). A failed chunk leaves those
 *   pairs absent (the evidence builder then says data_unavailable); nothing is estimated.
 *   Transit (bus/subway) minutes are NOT computed here: no keyless source exists.
 * Connection: reads src/data/listings-snapshot.json, backend/data/destinations.json and the
 *   existing backend/data/routed-times.json. Consumed by scripts/refresh-listing-evidence.mjs
 *   (commute.destinations). Run after import-commute.mjs: `npm run refresh:commute-destinations`.
 */
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const [snap, dests, routed] = await Promise.all([
  read("src/data/listings-snapshot.json"),
  read("backend/data/destinations.json"),
  read("backend/data/routed-times.json"),
]);
const PROFILES = {
  walk: "https://routing.openstreetmap.de/routed-foot/table/v1/foot/",
  bike: "https://routing.openstreetmap.de/routed-bike/table/v1/bike/",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const homes = snap.homes;
const targets = dests.items.map((d) => ({ id: d.id, name: d.name, lon: d.longitude, lat: d.latitude }));

/**
 * @summary One OSRM table request with three polite retries.
 * Syntax: `sources=`/`destinations=` take index lists into the coordinate string.
 * Logic: returns the parsed reply only when OSRM says code "Ok"; otherwise null after 3 tries.
 * Connection: called once per chunk per profile by the loop below.
 */
async function table(base, sources) {
  const coords = [...sources, ...targets].map((p) => `${p.lon},${p.lat}`).join(";");
  const si = sources.map((_, i) => i).join(";");
  const di = targets.map((_, i) => i + sources.length).join(";");
  const url = `${base}${coords}?sources=${si}&destinations=${di}&annotations=distance,duration`;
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
    await sleep(2000);
  }
  return null;
}

let pairs = 0;
let failedChunks = 0;
for (const [mode, base] of Object.entries(PROFILES)) {
  for (let i = 0; i < homes.length; i += 80) {
    const chunk = homes.slice(i, i + 80);
    const j = await table(base, chunk.map((h) => ({ lon: h.listing.longitude, lat: h.listing.latitude })));
    process.stdout.write(`\r${mode}: ${Math.min(i + 80, homes.length)}/${homes.length}`);
    if (!j) {
      failedChunks++;
      continue;
    }
    chunk.forEach((h, r) => {
      const entry = (routed.byId[h.id] ??= {});
      const out = (entry.destinations ??= {});
      targets.forEach((t, c) => {
        const d = j.distances[r][c];
        const s = j.durations[r][c];
        if (d == null || s == null) return;
        (out[t.id] ??= { name: t.name })[mode] = { distM: Math.round(d), min: Math.round(s / 60) };
        pairs++;
      });
    });
    await sleep(500);
  }
}
routed.destinationsMeta = {
  capturedAt: new Date().toISOString(),
  source: "FOSSGIS OSRM foot and bike profiles (OpenStreetMap)",
  sourceUrl: "https://routing.openstreetmap.de/",
  license: "Routing © OpenStreetMap contributors, ODbL 1.0",
  method:
    "OSRM table service per profile; network distance and free-flow duration from the listing's approximate point to each destination's representative point. Not door-to-door; no transit.",
  destinations: targets.map((t) => ({ id: t.id, name: t.name })),
  modes: Object.keys(PROFILES),
  pairs,
  failedChunks,
};
await writeFile("backend/data/routed-times.json", JSON.stringify(routed, null, 2) + "\n");
console.log(`\n${pairs} listing-destination-mode pairs; failed chunks: ${failedChunks}`);
