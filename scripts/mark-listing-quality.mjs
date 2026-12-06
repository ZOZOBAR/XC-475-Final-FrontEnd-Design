/**
 * @summary Decides which MAPC listings the site shows, and records why each other one is held back.
 * Syntax: reads two JSON files with readFileSync, builds a Map of reasons by listing id, writes
 *   one JSON file. Run with `npm run refresh:listing-quality` (no arguments).
 * Logic: a listing is shown only if all four rules pass. Nothing is deleted from the snapshot or
 *   the evidence files; this file is a display list, so a rule can be changed and re-run.
 *   1. building_not_confirmed: the evidence build did not match it to one City parcel
 *      (parcel.match !== "verified").
 *   2. rent_implausible: asking rent is under MIN_RENT_SHARE of HUD's fair rent for that ZIP and
 *      bedroom count (for example $500 studios where HUD's figure is about $2,500).
 *   3. missing_details: the matched building has no address or no building type on record.
 *   4. duplicate: same map point, rent and bedroom count as a newer shown listing.
 *   Posts from August stay: every row was seen online in September (Dhruv, 2026-12-06).
 *   The first rule that fails is the recorded reason; duplicates are judged last, among survivors.
 * Connection: input src/data/listings-snapshot.json (scripts/import-listings.mjs) and
 *   public/evidence/<area>.json (scripts/refresh-listing-evidence.mjs). Output
 *   src/data/listing-quality.json, read by src/data/demo.ts (Explore) and, through
 *   backend/datasets.mjs, by /api/listings in backend/api.mjs.
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const MIN_RENT_SHARE = 0.4;
const snapshot = JSON.parse(readFileSync("src/data/listings-snapshot.json", "utf8"));
const evidence = new Map();
for (const file of readdirSync("public/evidence")) {
  if (file === "index.json" || file === "neighborhoods.json") continue;
  const doc = JSON.parse(readFileSync("public/evidence/" + file, "utf8"));
  for (const e of doc.listings ?? []) evidence.set(e.listingId, e);
}
const hidden = {};
const survivors = [];
for (const h of snapshot.homes) {
  const ev = evidence.get(h.id);
  const fair = ev?.fairRent?.hudSafmr ?? null;
  if (ev?.parcel?.match !== "verified") hidden[h.id] = "building_not_confirmed";
  else if (fair !== null && h.rent < fair * MIN_RENT_SHARE) hidden[h.id] = "rent_implausible";
  else if (!ev.nearestParcel?.address?.value || !ev.nearestParcel?.buildingType?.value) hidden[h.id] = "missing_details";
  else survivors.push(h);
}
// Newest post first, then id, so the kept copy of a duplicate is stable between runs.
survivors.sort((a, b) => b.listing.postedAt.localeCompare(a.listing.postedAt) || a.id.localeCompare(b.id));
const seen = new Set();
let shown = 0;
for (const h of survivors) {
  const key = [h.listing.latitude, h.listing.longitude, h.rent, h.beds].join("|");
  if (seen.has(key)) hidden[h.id] = "duplicate";
  else {
    seen.add(key);
    shown++;
  }
}
const counts = { total: snapshot.homes.length, shown, building_not_confirmed: 0, rent_implausible: 0, missing_details: 0, duplicate: 0 };
for (const reason of Object.values(hidden)) counts[reason] = (counts[reason] ?? 0) + 1;
const byNeighborhood = {};
for (const h of snapshot.homes) if (!hidden[h.id]) byNeighborhood[h.area] = (byNeighborhood[h.area] ?? 0) + 1;
writeFileSync(
  "src/data/listing-quality.json",
  JSON.stringify({
    schemaVersion: 1,
    capturedAt: new Date().toISOString(),
    builtBy: "scripts/mark-listing-quality.mjs",
    listingsPeriod: snapshot.period,
    rules: {
      building_not_confirmed: "Not matched to one City of Boston parcel (MAPC parcel id, map point and ZIP must agree).",
      rent_implausible: "Asking rent under " + MIN_RENT_SHARE * 100 + "% of HUD's fair rent for the ZIP and bedroom count.",
      missing_details: "Matched building has no address or building type on record.",
      duplicate: "Same map point, rent and bedroom count as a newer listing that is shown.",
    },
    counts,
    byNeighborhood,
    hidden,
  }) + "\n",
);
console.log(JSON.stringify(counts), JSON.stringify(byNeighborhood));
