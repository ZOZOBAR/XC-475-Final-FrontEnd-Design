import { readFile, writeFile, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { validPoint, pointInGeometry } from "../backend/geo.mjs";
const input = process.argv[2];
if (!input)
  throw new Error(
    "Pass the downloaded MAPC Boston September 2026 full-units CSV",
  );
const bytes = await readFile(input),
  rows = parse(bytes, { columns: true, bom: true, skip_empty_lines: true });
for (const field of [
  "id",
  "ask",
  "bedrooms",
  "latitude",
  "longitude",
  "post_date",
  "created_date",
  "roomrent",
  "sublet",
  "shared",
  "shortterm",
  "month",
  "year",
])
  if (!(field in rows[0])) throw new Error("Missing field " + field);
const geo = JSON.parse(
  await readFile("backend/data/neighborhoods.json", "utf8"),
);
const pilot = ["Allston", "Brighton", "Fenway", "Mission Hill"];
const candidates = new Map();
let excluded = 0;
for (const r of rows) {
  const rent = r.ask.trim() ? Number(r.ask) : NaN,
    beds = r.bedrooms.trim() ? Number(r.bedrooms) : NaN,
    point = [Number(r.longitude), Number(r.latitude)];
  if (Number(r.month) !== 9 || Number(r.year) !== 2026)
    throw new Error("Unexpected source period");
  if (
    !Number.isFinite(rent) ||
    rent <= 0 ||
    !Number.isInteger(beds) ||
    beds < 0 ||
    beds > 10 ||
    !r.latitude.trim() ||
    !r.longitude.trim() ||
    !validPoint(point) ||
    ["roomrent", "shared", "sublet", "shortterm"].some(
      (k) => r[k].toUpperCase() !== "FALSE",
    )
  ) {
    excluded++;
    continue;
  }
  // All of Boston: assign each listing to whichever Boston neighbourhood polygon contains it.
  // The four pilot areas still get the full map/amenity treatment downstream.
  const n = geo.neighborhoods.features.find((f) => pointInGeometry(point, f.geometry));
  if (!n) {
    excluded++;
    continue;
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(r.post_date) ||
    !Number.isFinite(Date.parse(r.post_date)) ||
    !/^2026-09-\d{2}$/.test(r.created_date)
  )
    throw new Error("Invalid listing dates");
  // Keep every eligible listing. Some MAPC ids are a public https URL (e.g. the original
  // Craigslist post); many are only an internal code. We store the URL when it is a real
  // https link, else null; the evidence step builds a live Zillow address-search link for all.
  let url = null;
  try {
    const u = new URL(r.id);
    if (u.protocol === "https:") url = u.href;
  } catch {
    url = null;
  }
  const id =
    "mapc-" + createHash("sha256").update(r.id).digest("hex").slice(0, 16);
  const record = {
    id,
    title:
      (beds === 0 ? "Studio" : beds + " bedroom") + " · " + n.properties.name,
    area: n.properties.name,
    rent,
    beds,
    baths: null,
    commute: null,
    x: 50,
    y: 50,
    transit: "Route unverified",
    heating: null,
    listing: {
      url: url,
      hasPublicLink: !!url,
      postedAt: r.post_date,
      observedAt: r.created_date,
      longitude: point[0],
      latitude: point[1],
      sourceNeighborhood: r.neighborhood_02 || null,
      availability: "unknown",
      coordinateMethod:
        "MAPC source point; approximate, not a verified building or unit",
      // New in the full feed: fields the stratified sample dropped. yearBuilt and
      // landUse come straight from MAPC; parlocId is the MassGIS LOC_ID that joins
      // to building footprints (footprint id = parlocId without the "M_" prefix).
      zip: r.zip_code && r.zip_code.trim() ? r.zip_code.trim() : null,
      yearBuilt: Number(r.yr_built) > 0 ? Number(r.yr_built) : null,
      landUse: r.luc_adj_1 && r.luc_adj_1.trim() ? r.luc_adj_1.trim() : null,
      parlocId:
        r.parloc_id && r.parloc_id.trim().toUpperCase() !== "NA"
          ? r.parloc_id.trim()
          : null,
    },
  };
  if (
    !candidates.has(id) ||
    candidates.get(id).listing.observedAt < r.created_date
  )
    candidates.set(id, record);
}
// A small stratified pilot, not an inventory or market median: up to four
// latest-observed source records per area/bedroom count (studio to four beds).
const all = [...candidates.values()].sort(
  (a, b) =>
    b.listing.observedAt.localeCompare(a.listing.observedAt) ||
    a.id.localeCompare(b.id),
);
// Full feed: every eligible listing across all Boston neighbourhoods, grouped by
// neighbourhood then bedroom count. The four pilot areas keep the full map/amenity treatment.
const areasPresent = [...new Set(all.map((h) => h.area))].sort();
const homes = [];
for (const area of areasPresent)
  for (let beds = 0; beds <= 10; beds++)
    homes.push(...all.filter((h) => h.area === area && h.beds === beds));
if (homes.length < 20) throw new Error("Unexpectedly small feed");
const snapshot = {
  schemaVersion: 1,
  source: "MAPC Metro Boston Rental Listings",
  sourceUrl:
    "https://mapc-org.sharefile.com/public/share/web-s38a116d15d4249b4a8b3a104bcb4f443",
  sourceFile:
    "2026-09 September Rental Listings/Boston/listings_BOSTON_unique_clean_full_units_2026-9.csv",
  period: "2026-09",
  retrievedAt: new Date().toISOString(),
  sha256: createHash("sha256").update(bytes).digest("hex"),
  rawRows: rows.length,
  eligiblePilotRows: all.length,
  excludedRows: excluded,
  pilotAreas: pilot,
  coverage:
    "All eligible MAPC rental listings across every Boston neighbourhood (studio to 10 beds). The four pilot areas (Allston, Brighton, Fenway, Mission Hill) also carry the full map and amenity layer. September 2026 observations; current availability unknown.",
  homes,
};
await writeFile(
  "src/data/listings-snapshot.json.tmp",
  JSON.stringify(snapshot, null, 2) + "\n",
);
await rename(
  "src/data/listings-snapshot.json.tmp",
  "src/data/listings-snapshot.json",
);
console.log(
  JSON.stringify({
    rawRows: rows.length,
    eligible: all.length,
    selected: homes.length,
    areas: pilot,
  }),
);
