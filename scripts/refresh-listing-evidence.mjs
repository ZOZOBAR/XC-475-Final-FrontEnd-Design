import { readFile, writeFile } from "node:fs/promises";
import { recordManifest } from "./lib/manifest.mjs";

/**
 * @summary Builds one evidence object per MAPC listing from the committed snapshots (offline).
 * Syntax: top-level await + JSON.parse read the reviewed snapshots already in the repo.
 * Logic: join each listing to its nearest parcel, attach that parcel's building row and
 *   RentSmart report history, compute per-category ratings vs comparable listings, and
 *   derive deterministic flags. No network, no invented data: missing = null + a status.
 * Connection: inputs are src/data/listings-snapshot.json, backend/data/neighborhoods.json,
 *   backend/data/buildings.json, backend/data/safmr.json (all built by the import-* scripts).
 *   Output src/data/listings-evidence.json is the per-listing layer the Explore/detail view reads,
 *   the complement to the aggregate src/data/evidence-snapshot.json from refresh-evidence.mjs.
 */

const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const [listings, geo, buildingsDoc, safmr, landlord] = await Promise.all([
  read("src/data/listings-snapshot.json"),
  read("backend/data/neighborhoods.json"),
  read("backend/data/buildings.json"),
  read("backend/data/safmr.json"),
  read("src/data/landlord-snapshot.json"),
]);

// Syntax: load the four per-neighbourhood OSM amenity GeoJSONs into one flat point list.
// Logic: each feature is a cafe/convenience/supermarket with a Point geometry; flatten to
//   {kind,name,lon,lat} so nearby + daily-life can measure straight-line distance.
// Connection: files are backend/data/footprints/<area>-amenities.geojson (download-footprints.mjs).
const amenitySlugs = ["allston", "brighton", "fenway", "mission-hill"];
const amenities = (
  await Promise.all(amenitySlugs.map((s) => read(`backend/data/footprints/${s}-amenities.geojson`)))
).flatMap((fc) =>
  fc.features.map((ft) => ({
    kind: ft.properties.kind,
    name: ft.properties.name,
    longitude: ft.geometry.coordinates[0],
    latitude: ft.geometry.coordinates[1],
  })),
);
const DAILY_LIFE_M = 804.672; // 0.5 mi walkshed for the daily-life amenity count

// Syntax: Map keyed by bare parcel id → the real FY2026 assessment fields.
// Logic: landlord-snapshot carries 65 reviewed Property Assessment rows (owner + property type).
//   Only these parcels can show a real owner-of-record; everything else stays data_unavailable.
// Connection: src/data/landlord-snapshot.json (refresh-landlord-lab.mjs); fills nearestParcel owner/landUse.
const assessmentByParcel = new Map((landlord.assessments?.rows ?? []).map((r) => [String(r.parcel), r]));

// Syntax: Math trig on radians; 6371000 m is Earth's radius.
// Logic: great-circle distance between two lon/lat points, in metres.
// Connection: used for nearest-parcel, comparables radius, and nearest transit stop.
function metres(aLon, aLat, bLon, bLat) {
  const r = Math.PI / 180,
    R = 6371000;
  const dLat = (bLat - aLat) * r,
    dLon = (bLon - aLon) * r;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
const RADIUS_M = 402.336; // 0.25 mi
const MIN_COMPS = 8;

// Syntax: Map keyed by parcelId indexes the two parcel-level layers once.
// Logic: buildings.rows is a column-array; zip it to objects keyed by propertyId.
// Connection: lets the per-listing loop look up a building in O(1) by nearest parcelId.
const col = buildingsDoc.columns;
const idx = (name) => col.indexOf(name);
const buildingByParcel = new Map(
  buildingsDoc.rows.map((row) => [
    row[idx("propertyId")].replace(/^parcel-/, ""), // properties.parcelId is bare; buildings.propertyId is prefixed
    {
      address: row[idx("address")],
      problemProperty: row[idx("problemProperty")] === "Y",
      openViolationCount: Number(row[idx("openViolationCount")]) || 0,
      violationsLast6Months: Number(row[idx("violationsLast6Months")]) || 0,
      unitsInBuilding: Number(row[idx("unitsInBuilding")]) || null,
      buildingOwnerOccupied: row[idx("buildingOwnerOccupied")] === "Y",
      unitOwnerOccupied: row[idx("unitOwnerOccupied")] === "Y",
    },
  ]),
);

// Logic: group RentSmart reports by parcel so a building's record history is one lookup.
const reportsByParcel = new Map();
for (const rep of geo.reports) {
  if (!rep.parcelId) continue;
  (reportsByParcel.get(rep.parcelId) ?? reportsByParcel.set(rep.parcelId, []).get(rep.parcelId)).push(rep);
}
const TYPE_BUCKET = (t) =>
  /sanitation/i.test(t) ? "sanitation" : /complaint/i.test(t) ? "complaint" : "violation";

// Logic: parcel(bare) -> neighbourhoodId, and a per-neighbourhood distribution of open
//   violations per unit across ALL matched buildings. Violation rate is not bed-dependent,
//   so the benchmark is the whole neighbourhood, giving a real (large) peer set.
const parcelArea = new Map(geo.properties.map((p) => [p.parcelId, p.neighborhoodId]));
const areaRates = {};
for (const [pid, bb] of buildingByParcel) {
  if (!bb.unitsInBuilding) continue;
  const a = parcelArea.get(pid);
  if (!a) continue;
  (areaRates[a] ??= []).push(bb.openViolationCount / bb.unitsInBuilding);
}
const areaId = (area) => area.toLowerCase().replace(/\s+/g, "-");

const transit = geo.amenities.filter((a) => a.kind === "Transit station");
const zipOf = (addr) => (addr && addr.match(/\b(\d{5})\b/)?.[1]) || null;

// Logic: nearest of a point set to a listing, returned with its straight-line metres.
function nearest(items, lon, lat) {
  let best = null,
    bestD = Infinity;
  for (const it of items) {
    const d = metres(lon, lat, it.longitude, it.latitude);
    if (d < bestD) (bestD = d), (best = it);
  }
  return best && { item: best, distanceM: Math.round(bestD) };
}

// Logic: 1-10 where a LOWER raw value scores higher (price, violations). Rank within peers.
function invertScore(value, peers) {
  const sorted = [...peers].sort((a, b) => a - b);
  const below = sorted.filter((v) => v < value).length;
  const pct = below / (sorted.length - 1 || 1); // 0 = cheapest
  return Math.max(1, Math.min(10, Math.round((1 - pct) * 9 + 1)));
}
// Logic: 1-10 where a HIGHER raw value scores higher (more amenities = better daily life).
function directScore(value, peers) {
  const sorted = [...peers].sort((a, b) => a - b);
  const below = sorted.filter((v) => v < value).length;
  const pct = below / (sorted.length - 1 || 1);
  return Math.max(1, Math.min(10, Math.round(pct * 9 + 1)));
}
const quartile3 = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length * 0.75)] : null;
};

const homes = listings.homes;
// Daily-life distribution: amenity count within the 0.5-mi walkshed of every listing, to rank each.
const walkCountAll = homes.map((h) => amenities.filter((a) => metres(h.listing.longitude, h.listing.latitude, a.longitude, a.latitude) <= DAILY_LIFE_M).length);
const objects = homes.map((home) => {
  const { longitude: lon, latitude: lat } = home.listing;
  const area = home.area;

  // Parcel match. MAPC gives an approximate point and no address, so a VERIFIED
  // building match is impossible from this source; nearest parcel is approximate only.
  const np = nearest(geo.properties, lon, lat);
  const parcel = np
    ? { pid: np.item.parcelId.replace(/^parcel-/, ""), parcelId: np.item.parcelId, match: "approximate", distanceM: np.distanceM }
    : { pid: null, parcelId: null, match: "none", distanceM: null };

  const b = parcel.parcelId ? buildingByParcel.get(parcel.parcelId) : null;
  const reps = parcel.parcelId ? reportsByParcel.get(parcel.parcelId) ?? [] : [];
  const repDates = reps.map((r) => r.date).filter(Boolean).sort();
  const byType = reps.reduce((m, r) => ((m[TYPE_BUCKET(r.type)] = (m[TYPE_BUCKET(r.type)] || 0) + 1), m), {});

  // Comparables: same bed band within 0.25 mi (listing-to-listing; valid regardless of parcel match).
  const comps = homes.filter(
    (h) => h !== home && h.beds === home.beds && metres(lon, lat, h.listing.longitude, h.listing.latitude) <= RADIUS_M,
  );
  const areaComps = homes.filter((h) => h !== home && h.beds === home.beds && h.area === area);

  const priceRating =
    comps.length >= MIN_COMPS
      ? { score: invertScore(home.rent, [...comps.map((c) => c.rent), home.rent]), basis: `vs ${comps.length} listings within 0.25 mi, ${home.beds}BR`, state: "records_found" }
      : { score: null, state: "not_enough_data", have: comps.length, need: MIN_COMPS };
  // Neighborhood benchmark price: a usable signal while the 70-row sample is too thin for 0.25 mi comps.
  const priceArea =
    areaComps.length >= 3
      ? { score: invertScore(home.rent, [...areaComps.map((c) => c.rent), home.rent]), basis: `vs ${areaComps.length} ${home.beds}BR listings in ${area}`, state: "records_found" }
      : { score: null, state: "not_enough_data", have: areaComps.length };

  // Maintenance rating + violation-rate flag use the whole-neighbourhood building distribution.
  const peerRates = areaRates[areaId(area)] ?? [];
  const myRate = b && b.unitsInBuilding ? b.openViolationCount / b.unitsInBuilding : null;
  const maintenance =
    myRate !== null && peerRates.length >= MIN_COMPS
      ? { score: invertScore(myRate, [...peerRates, myRate]), basis: `open violations per unit vs ${peerRates.length} ${area} buildings`, state: "not_verified", note: "nearest-parcel match is approximate" }
      : { score: null, state: myRate === null ? "data_unavailable" : "not_enough_data" };

  const zip = b ? zipOf(b.address) || zipOf(np?.item.address) : zipOf(np?.item.address);
  const fmr = zip && safmr.zips[zip] ? safmr.zips[zip][String(home.beds)] : null;
  const fairRent = fmr
    ? { zip, hudSafmr: fmr, deltaPct: Math.round(((home.rent - fmr) / fmr) * 100), state: "records_found" }
    : { zip: zip ?? null, hudSafmr: null, deltaPct: null, state: zip ? "data_unavailable" : "not_verified" };

  const tStop = nearest(transit, lon, lat);

  // Nearby daily-life amenities (OSM): nearest cafe + nearest grocery, and a walkshed count.
  const cafes = amenities.filter((a) => a.kind === "cafe");
  const groceries = amenities.filter((a) => a.kind === "supermarket" || a.kind === "convenience");
  const nearCafe = nearest(cafes, lon, lat);
  const nearGrocery = nearest(groceries, lon, lat);
  const walkCount = amenities.filter((a) => metres(lon, lat, a.longitude, a.latitude) <= DAILY_LIFE_M).length;

  // Real owner-of-record only when the nearest parcel is in the 65-row assessment set.
  const assess = parcel.pid ? assessmentByParcel.get(parcel.pid) : null;

  // Deterministic flags (observations, never verdicts).
  const flags = [];
  if (b?.problemProperty)
    flags.push({ type: "problem_property", severity: "high", evidence: "City problem-property designation on nearest parcel", source: "STR Eligibility", note: "designation, not a repair status; nearest parcel is approximate" });
  const q3 = quartile3(peerRates);
  if (myRate !== null && q3 !== null && myRate > q3 && peerRates.length >= MIN_COMPS)
    flags.push({ type: "high_violation_rate", severity: "medium", evidence: `${myRate.toFixed(2)} open violations/unit vs ${area} Q3 ${q3.toFixed(2)}`, source: "STR Eligibility", note: "nearest parcel is approximate" });
  // No time-on-market flag: MAPC gives posted/observed dates, not a removal date, so true market time is unknown.

  return {
    listingId: home.id,
    title: home.title,
    neighborhood: area,
    rent: home.rent,
    beds: home.beds,
    baths: null,
    location: { lon, lat, precision: "approximate" },
    sourceUrl: home.listing.url,
    observedDate: home.listing.observedAt,
    parcel,
    // Per product rule, an approximate parcel match is shown as NEARBY CONTEXT, not a verified building record.
    nearestParcel: b
      ? {
          verified: false,
          matchConfidence: "approximate",
          distanceM: parcel.distanceM,
          unitsInBuilding: { value: b.unitsInBuilding, state: b.unitsInBuilding ? "records_found" : "no_records_found" },
          ownerOccupied: { value: b.buildingOwnerOccupied, state: "records_found" },
          problemProperty: { value: b.problemProperty, state: "records_found" },
          strOpenViolations: { value: b.openViolationCount, last6Months: b.violationsLast6Months, state: "records_found" },
          ownerOfRecord: assess?.owner ? { value: assess.owner, state: "records_found", source: "Property Assessment FY2026", note: "owner of record is not the responsible party" } : { value: null, state: "data_unavailable", note: "parcel not in the 65-row assessment set" },
          landUse: assess?.propertyType ? { value: assess.propertyType, state: "records_found", source: "Property Assessment FY2026" } : { value: null, state: "data_unavailable" },
          yearBuilt: { value: null, state: "data_unavailable", note: "not in pilot assessment rows" },
        }
      : { verified: false, matchConfidence: parcel.match, state: "no_records_found" },
    records: {
      rentsmart: reps.length
        ? { total: reps.length, byType, openCount: null, latestDate: repDates.at(-1), earliestDate: repDates[0], source: "RentSmart", state: "records_found", note: "attached via approximate parcel; status/open not in source" }
        : { total: 0, state: parcel.parcelId ? "no_records_found" : "data_unavailable" },
    },
    fairRent,
    commute: { destination: "BU Charles River", routedMin: null, mode: "walk", state: "not_verified", note: "no routing yet" },
    nearby: {
      tStop: tStop ? { name: tStop.item.name, distM: tStop.distanceM, walkMin: null, state: "not_verified" } : { state: "data_unavailable" },
      cafe: nearCafe ? { name: nearCafe.item.name, distM: nearCafe.distanceM, walkMin: null, state: "records_found", note: "OSM; straight-line" } : { state: "no_records_found" },
      grocery: nearGrocery ? { name: nearGrocery.item.name, kind: nearGrocery.item.kind, distM: nearGrocery.distanceM, walkMin: null, state: "records_found", note: "OSM; straight-line" } : { state: "no_records_found" },
      park: { state: "data_unavailable", note: "parks not in the OSM amenity extract" },
      amenitiesWithin800m: walkCount,
    },
    ratings: { basis: "no single score; each category vs comparables", price: priceRating, priceAreaBenchmark: priceArea, maintenance, commute: { score: null, state: "not_verified" }, quiet: { score: null, state: "not_verified" }, dailyLife: { score: directScore(walkCount, walkCountAll), basis: `${walkCount} cafes/shops within 0.5 mi vs other listings`, state: "records_found", note: "OSM amenities; straight-line" } },
    flags,
    evidenceRollup: b || reps.length ? "nearby_context_with_gaps" : "listing_only",
  };
});

// Group by neighborhood for the per-area files the UI loads.
const byNeighborhood = {};
for (const o of objects) (byNeighborhood[o.neighborhood] ??= []).push(o);

const out = {
  schemaVersion: 1,
  capturedAt: new Date().toISOString(),
  builtBy: "scripts/refresh-listing-evidence.mjs (offline join of committed snapshots)",
  unit: "one evidence object per MAPC listing",
  method: {
    parcelMatch: "nearest parcel by straight-line distance; MAPC points are approximate and carry no address, so matches are 'approximate', never 'verified'. Building/landlord records are shown as nearby context, not a verified building record.",
    ratings: `per category, no single score; comparables are same-bed listings within 0.25 mi (>= ${MIN_COMPS}) else not_enough_data; a neighborhood benchmark is also provided`,
    flags: "deterministic observations (problem_property, high_violation_rate, time_on_market), never verdicts",
    states: "records_found | no_records_found | data_unavailable | not_verified | coming_later; unknown is never 0",
  },
  sources: {
    listings: { source: listings.source, period: listings.period, sha256: listings.sha256 },
    parcelsAndReports: { file: "backend/data/neighborhoods.json", capturedAt: geo.capturedAt },
    buildings: { source: buildingsDoc.source, observedAt: buildingsDoc.observedAt },
    safmr: { kind: safmr.kind, effectiveDate: safmr.effectiveDate },
  },
  caveats: [
    "No verified per-building record is possible from the MAPC sample: it has an approximate point and no address. Verified matches need a geocoded street address (full MAPC file or listing address).",
    "RentSmart reports carry no open/closed status, so open counts are null, not 0.",
    "Property Assessment (owner, year built, land use) is not in the pilot export; those fields are data_unavailable.",
    "Only 70 sampled listings exist, so most 0.25-mi comparable sets fall below the threshold; a neighborhood benchmark is given alongside.",
  ],
  counts: {
    listings: objects.length,
    byNeighborhood: Object.fromEntries(Object.entries(byNeighborhood).map(([k, v]) => [k, v.length])),
    withNearbyBuilding: objects.filter((o) => o.nearestParcel.verified === false && o.nearestParcel.distanceM !== undefined && o.records.rentsmart.total > 0).length,
    withPriceRating: objects.filter((o) => o.ratings.price.score !== null).length,
    withAreaPrice: objects.filter((o) => o.ratings.priceAreaBenchmark.score !== null).length,
    withMaintenance: objects.filter((o) => o.ratings.maintenance.score !== null).length,
    withFairRent: objects.filter((o) => o.fairRent.state === "records_found").length,
    withDailyLife: objects.filter((o) => o.ratings.dailyLife.score !== null).length,
    withNearbyCafe: objects.filter((o) => o.nearby.cafe.state === "records_found").length,
    withNearbyGrocery: objects.filter((o) => o.nearby.grocery.state === "records_found").length,
    withOwnerOfRecord: objects.filter((o) => o.nearestParcel.ownerOfRecord?.state === "records_found").length,
    flagged: objects.filter((o) => o.flags.length).length,
  },
  byNeighborhood,
};

await writeFile("src/data/listings-evidence.json", JSON.stringify(out, null, 2) + "\n");

/**
 * @summary Records the derived evidence file in backend/data/manifest.json.
 * Syntax: recordManifest() (scripts/lib/manifest.mjs) hashes the written file and rewrites the
 *   manifest atomically; the entry keeps the input files and their own dates.
 * Logic: CLAUDE.md requires a manifest row per dataset. This file is derived, not downloaded, so
 *   its "source" is the committed inputs and its license is inherited from them.
 * Connection: backend/datasets.mjs loads the same file as `listingEvidence`; docs/data-review.md
 *   describes the join.
 */
await recordManifest("listing-evidence", {
  label: "NestQ per-listing evidence (derived, offline join)",
  sourceUrl: "https://github.com/VedantKejariwal/xc475Codebase/blob/mvp2/scripts/refresh-listing-evidence.mjs",
  license: "Derived from the committed inputs; each input keeps its own license (MAPC, City of Boston PDDL, HUD, OpenStreetMap ODbL).",
  retrievedAt: out.capturedAt,
  observedAt: listings.period,
  inputs: [
    "src/data/listings-snapshot.json",
    "backend/data/neighborhoods.json",
    "backend/data/buildings.json",
    "backend/data/safmr.json",
    "src/data/landlord-snapshot.json",
    "backend/data/footprints/<area>-amenities.geojson",
  ],
  file: "src/data/listings-evidence.json",
});
console.log(JSON.stringify(out.counts, null, 2));
