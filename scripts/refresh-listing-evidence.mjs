import { readFile, writeFile } from "node:fs/promises";
import { recordManifest } from "./lib/manifest.mjs";

/**
 * @summary Builds one evidence object per MAPC listing, citywide (all Boston neighbourhoods).
 * Syntax: top-level await + JSON.parse read the committed support snapshots.
 * Logic: match each listing to its nearest parcel (citywide index from RentSmart), attach the
 *   parcel's FY2026 assessment (owner, units, year, beds/baths, heating, value), its complaint/
 *   violation history, routed walking times, a Street View link, and per-category ratings. The
 *   four pilot areas also get OSM daily-life amenities. No invented data: missing = null + state.
 * Connection: inputs src/data/listings-snapshot.json, backend/data/citywide-parcels.json,
 *   backend/data/assessment-citywide.json, backend/data/safmr.json, backend/data/routed-times.json,
 *   backend/data/buildings.json (pilot STR), backend/data/footprints/<area>-amenities.geojson (pilot).
 *   Output src/data/listings-evidence.json is the per-listing layer the Explore/detail view reads.
 */

const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const [listings, parcelsObj, assessment, safmr, routedTimes, buildingsDoc] = await Promise.all([
  read("src/data/listings-snapshot.json"),
  read("backend/data/citywide-parcels.json"),
  read("backend/data/assessment-citywide.json"),
  read("backend/data/safmr.json"),
  read("backend/data/routed-times.json"),
  read("backend/data/buildings.json"),
]);
const routedById = routedTimes.byId;
// Featured areas get the dedicated map/neighbourhood page. Daily-life is driven by amenity data
// presence (below), not this set, so it degrades honestly where an amenity extract is missing.
const PILOT = new Set(["Allston", "Brighton", "Fenway", "Back Bay"]);

// OSM amenities (cafe/convenience/supermarket) power the daily-life rating for areas we have extracts for.
const SLUG_TO_AREA = { allston: "Allston", brighton: "Brighton", fenway: "Fenway", "mission-hill": "Mission Hill", "back-bay": "Back Bay" };
const amenityFiles = await Promise.all(
  Object.keys(SLUG_TO_AREA).map(async (s) => { try { return [s, await read(`backend/data/footprints/${s}-amenities.geojson`)]; } catch { return [s, null]; } }),
);
const areasWithAmenities = new Set();
const amenities = amenityFiles.flatMap(([s, fc]) => {
  if (!fc) return [];
  areasWithAmenities.add(SLUG_TO_AREA[s]);
  return fc.features.map((ft) => ({ kind: ft.properties.kind, name: ft.properties.name, longitude: ft.geometry.coordinates[0], latitude: ft.geometry.coordinates[1] }));
});
const DAILY_LIFE_M = 804.672;

function metres(aLon, aLat, bLon, bLat) {
  const r = Math.PI / 180, R = 6371000;
  const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
const RADIUS_M = 402.336, MIN_COMPS = 8, VERIFIED_M = 40;
const num = (v) => { const n = Number(String(v ?? "").replace(/[^0-9.]/g, "")); return Number.isFinite(n) && n !== 0 ? n : null; };
const zip5 = (z) => (z ? String(z).trim().slice(0, 5) : null);

// Grid-bucket the ~39k parcels so nearest-parcel is a small local search per listing.
const CELL = 0.004;
const cellKey = (lat, lon) => `${Math.round(lat / CELL)},${Math.round(lon / CELL)}`;
const grid = new Map();
const parcels = Object.entries(parcelsObj).map(([pid, p]) => ({ pid, ...p }));
for (const p of parcels) (grid.get(cellKey(p.lat, p.lon)) ?? grid.set(cellKey(p.lat, p.lon), []).get(cellKey(p.lat, p.lon))).push(p);
function nearestParcel(lon, lat) {
  const cy = Math.round(lat / CELL), cx = Math.round(lon / CELL);
  let best = null, bestD = Infinity;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      for (const p of grid.get(`${cy + dy},${cx + dx}`) ?? []) {
        const d = metres(lon, lat, p.lon, p.lat);
        if (d < bestD) (bestD = d), (best = p);
      }
  return best && { p: best, distanceM: Math.round(bestD) };
}

// STR problem-property / open-violation precision for pilot parcels (keyed by bare PID).
const col = buildingsDoc.columns, bidx = (n) => col.indexOf(n);
const strByParcel = new Map(buildingsDoc.rows.map((row) => [row[bidx("propertyId")].replace(/^parcel-/, ""), { problemProperty: row[bidx("problemProperty")] === "Y", openViolationCount: Number(row[bidx("openViolationCount")]) || 0 }]));

const homes = listings.homes;
// Per-neighbourhood violations-per-unit benchmark across near-parcels that have assessment units.
const areaRates = {};
for (const p of parcels) {
  const a = assessment[p.pid]; const units = num(a?.resUnits);
  if (!units || !p.neighborhood) continue;
  (areaRates[p.neighborhood] ??= []).push((p.reports?.violation || 0) / units);
}
function invertScore(value, peers) { const s = [...peers].sort((a, b) => a - b); const below = s.filter((v) => v < value).length; const pct = below / (s.length - 1 || 1); return Math.max(1, Math.min(10, Math.round((1 - pct) * 9 + 1))); }
function directScore(value, peers) { const s = [...peers].sort((a, b) => a - b); const below = s.filter((v) => v < value).length; const pct = below / (s.length - 1 || 1); return Math.max(1, Math.min(10, Math.round(pct * 9 + 1))); }
const quartile3 = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length * 0.75)] : null; };

const walkCountAll = homes.map((h) => amenities.filter((a) => metres(h.listing.longitude, h.listing.latitude, a.longitude, a.latitude) <= DAILY_LIFE_M).length);
const buWalkAll = homes.map((h) => routedById[h.id]?.commuteToBU?.walkMin).filter((v) => v != null);

const objects = homes.map((home) => {
  const { longitude: lon, latitude: lat } = home.listing;
  const area = home.area;
  const isPilot = PILOT.has(area);
  const hasAmenities = areasWithAmenities.has(area);

  const np = nearestParcel(lon, lat);
  const parcel = np?.p ?? null;
  const pid = parcel?.pid ?? null;
  const assess = pid ? assessment[pid] : null;
  const str = pid ? strByParcel.get(pid) : null;
  const pZip = zip5(assess?.zip) || zip5(parcel?.zip);
  const zipMatch = !!(pZip && zip5(home.listing.zip) && pZip === zip5(home.listing.zip));
  const verified = !!(np && np.distanceM <= VERIFIED_M && zipMatch);
  const matchConfidence = np ? (verified ? "verified" : "approximate") : "none";
  const recState = verified ? "records_found" : "not_verified";

  const reports = parcel?.reports ?? null;

  // Comparables: same bed band within 0.25 mi (now dense citywide), plus a neighbourhood benchmark.
  const comps = homes.filter((h) => h !== home && h.beds === home.beds && metres(lon, lat, h.listing.longitude, h.listing.latitude) <= RADIUS_M);
  const areaComps = homes.filter((h) => h !== home && h.beds === home.beds && h.area === area);
  const priceRating = comps.length >= MIN_COMPS
    ? { score: invertScore(home.rent, [...comps.map((c) => c.rent), home.rent]), basis: `vs ${comps.length} listings within 0.25 mi, ${home.beds}BR`, state: "records_found" }
    : { score: null, state: "not_enough_data", have: comps.length, need: MIN_COMPS };
  const priceArea = areaComps.length >= 3
    ? { score: invertScore(home.rent, [...areaComps.map((c) => c.rent), home.rent]), basis: `vs ${areaComps.length} ${home.beds}BR listings in ${area}`, state: "records_found" }
    : { score: null, state: "not_enough_data", have: areaComps.length };

  const units = num(assess?.resUnits);
  const myRate = units && reports ? (reports.violation || 0) / units : null;
  const peerRates = areaRates[area] ?? [];
  const maintenance = myRate !== null && peerRates.length >= MIN_COMPS
    ? { score: invertScore(myRate, [...peerRates, myRate]), basis: `violations per unit vs ${peerRates.length} ${area} buildings`, state: recState }
    : { score: null, state: myRate === null ? "data_unavailable" : "not_enough_data" };

  const zip = pZip || zip5(home.listing.zip);
  const fmr = zip && safmr.zips[zip] ? safmr.zips[zip][String(home.beds)] : null;
  const fairRent = fmr
    ? { zip, hudSafmr: fmr, deltaPct: Math.round(((home.rent - fmr) / fmr) * 100), state: "records_found" }
    : { zip: zip ?? null, hudSafmr: null, deltaPct: null, state: zip ? "data_unavailable" : "not_verified" };

  // Daily-life amenities: pilot only (we have OSM extracts for the four areas).
  const nearCafe = hasAmenities ? nearestOf(amenities.filter((a) => a.kind === "cafe"), lon, lat) : null;
  const nearGrocery = hasAmenities ? nearestOf(amenities.filter((a) => a.kind === "supermarket" || a.kind === "convenience"), lon, lat) : null;
  const walkCount = hasAmenities ? amenities.filter((a) => metres(lon, lat, a.longitude, a.latitude) <= DAILY_LIFE_M).length : null;

  const routed = routedById[home.id] || null;
  const yearBuilt = home.listing.yearBuilt ?? num(assess?.yrBuilt) ?? num(parcel?.yearBuilt);
  const yearSource = home.listing.yearBuilt ? "MAPC" : assess?.yrBuilt ? "Property Assessment FY2026" : parcel?.yearBuilt ? "RentSmart" : null;
  const owner = assess?.owner || parcel?.owner || null;

  const flags = [];
  if (str?.problemProperty) flags.push({ type: "problem_property", severity: "high", evidence: "City problem-property designation on the matched parcel", source: "STR Eligibility", note: "a designation, not a repair status" });
  const q3 = quartile3(peerRates);
  if (myRate !== null && q3 !== null && myRate > q3 && peerRates.length >= MIN_COMPS)
    flags.push({ type: "high_violation_rate", severity: "medium", evidence: `${myRate.toFixed(2)} violations/unit vs ${area} Q3 ${q3.toFixed(2)}`, source: "RentSmart" });

  const hasRecords = !!(parcel || assess);
  return {
    listingId: home.id,
    title: home.title,
    neighborhood: area,
    isPilotArea: isPilot,
    rent: home.rent,
    beds: home.beds,
    baths: null,
    location: { lon, lat, precision: "approximate" },
    // Outbound link the user clicks to go see/rent the place. The original MAPC post is usually
    // expired, so the primary link is a live Zillow search for the building's address (or the
    // neighbourhood when no address matched). originalPost keeps the source ad when it was public.
    outboundUrl: assess?.address
      ? `https://www.zillow.com/homes/for_rent/${encodeURIComponent(assess.address + ", Boston, MA " + (pZip || ""))}/`
      : `https://www.zillow.com/homes/for_rent/${encodeURIComponent(area + ", Boston, MA")}/`,
    outboundLabel: assess?.address ? `See current listings for ${assess.address.replace(/\b\w/g, (c) => c.toUpperCase())}` : `See current ${area} rentals`,
    originalPost: home.listing.url || null,
    streetViewUrl: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`,
    observedDate: home.listing.observedAt,
    parcel: { pid, match: matchConfidence, distanceM: np?.distanceM ?? null, zipMatch },
    nearestParcel: hasRecords ? {
      verified, matchConfidence, distanceM: np?.distanceM ?? null,
      address: { value: assess?.address ?? null, state: assess?.address ? "records_found" : "data_unavailable", source: assess?.address ? "Property Assessment FY2026" : null },
      ownerOfRecord: owner ? { value: owner, state: "records_found", source: assess?.owner ? "Property Assessment FY2026" : "RentSmart", note: "owner of record is not the responsible party" } : { value: null, state: "data_unavailable" },
      ownerOccupied: assess?.ownerOcc ? { value: assess.ownerOcc === "Y", state: "records_found" } : { value: null, state: "data_unavailable" },
      yearBuilt: { value: yearBuilt ?? null, state: yearBuilt ? "records_found" : "data_unavailable", source: yearSource },
      landUse: assess?.luDesc ? { value: assess.luDesc, state: "records_found", source: "Property Assessment FY2026" } : (parcel?.propertyType ? { value: parcel.propertyType, state: "records_found", source: "RentSmart" } : { value: null, state: "data_unavailable" }),
      unitsInBuilding: { value: units ?? null, state: units ? "records_found" : "no_records_found" },
      buildingBeds: { value: num(assess?.beds), state: num(assess?.beds) ? "records_found" : "no_records_found" },
      buildingBaths: { value: assess ? (num(assess.fullBath) || 0) + 0.5 * (num(assess.halfBath) || 0) || null : null, state: num(assess?.fullBath) ? "records_found" : "no_records_found" },
      heating: { value: assess?.heatType || null, state: assess?.heatType ? "records_found" : "no_records_found" },
      parking: { value: num(assess?.parking), state: assess?.parking ? "records_found" : "no_records_found" },
      assessedValue: { value: assess?.totalValue || null, state: assess?.totalValue ? "records_found" : "data_unavailable" },
      problemProperty: str ? { value: str.problemProperty, state: "records_found" } : { value: null, state: "data_unavailable" },
    } : { verified: false, matchConfidence, state: "no_records_found" },
    records: {
      rentsmart: reports && reports.total ? { total: reports.total, byType: { violation: reports.violation, complaint: reports.complaint, sanitation: reports.sanitation }, openCount: null, latestDate: reports.latest, earliestDate: reports.earliest, source: "RentSmart", state: recState, note: "status/open not in source" } : { total: 0, state: parcel ? "no_records_found" : "data_unavailable" },
    },
    fairRent,
    commute: routed?.commuteToBU ? { destination: routed.commuteToBU.destination, routedMin: routed.commuteToBU.walkMin, distM: routed.commuteToBU.distM, mode: "walk", state: "records_found", source: "OSRM foot (OpenStreetMap)" } : { destination: "BU Charles River Campus", routedMin: null, mode: "walk", state: "data_unavailable" },
    nearby: {
      tStop: routed?.walkToNearestTStop ? { name: routed.walkToNearestTStop.name, distM: routed.walkToNearestTStop.distM, walkMin: routed.walkToNearestTStop.walkMin, state: "records_found", source: "OSRM foot (OpenStreetMap)" } : { state: "data_unavailable" },
      cafe: nearCafe ? { name: nearCafe.item.name, distM: nearCafe.distanceM, walkMin: null, state: "records_found", note: "OSM; straight-line" } : { state: hasAmenities ? "no_records_found" : "coming_later" },
      grocery: nearGrocery ? { name: nearGrocery.item.name, kind: nearGrocery.item.kind, distM: nearGrocery.distanceM, walkMin: null, state: "records_found", note: "OSM; straight-line" } : { state: hasAmenities ? "no_records_found" : "coming_later" },
      park: { state: "data_unavailable", note: "parks not in the OSM amenity extract" },
      amenitiesWithin800m: walkCount,
    },
    ratings: {
      basis: "no single score; each category vs comparables or a benchmark",
      price: priceRating, priceAreaBenchmark: priceArea, maintenance,
      commute: routed?.commuteToBU ? { score: invertScore(routed.commuteToBU.walkMin, [...buWalkAll]), basis: "routed walk to BU vs other listings", state: "records_found" } : { score: null, state: "data_unavailable" },
      quiet: { score: null, state: "not_verified" },
      dailyLife: hasAmenities ? { score: directScore(walkCount, walkCountAll.filter((v) => v > 0)), basis: `${walkCount} cafes/shops within 0.5 mi`, state: "records_found", note: "OSM amenities; straight-line" } : { score: null, state: "coming_later", note: "amenity extract not loaded for this area yet" },
    },
    flags,
    evidenceRollup: verified ? "verified_building" : hasRecords ? "nearby_context" : "listing_only",
  };
});

function nearestOf(items, lon, lat) {
  let best = null, bestD = Infinity;
  for (const it of items) { const d = metres(lon, lat, it.longitude, it.latitude); if (d < bestD) (bestD = d), (best = it); }
  return best && { item: best, distanceM: Math.round(bestD) };
}

const byNeighborhood = {};
for (const o of objects) (byNeighborhood[o.neighborhood] ??= []).push(o);

const out = {
  schemaVersion: 1,
  capturedAt: new Date().toISOString(),
  builtBy: "scripts/refresh-listing-evidence.mjs (citywide offline join)",
  unit: "one evidence object per MAPC listing, all Boston neighbourhoods",
  pilotAreas: [...PILOT],
  method: {
    coverage: "All Boston neighbourhoods. The four pilot areas also carry OSM daily-life amenities; elsewhere daily-life is coming_later.",
    parcelMatch: `nearest parcel centroid (RentSmart citywide index); 'verified' when within ${VERIFIED_M} m AND the listing ZIP equals the parcel ZIP, else 'approximate'.`,
    assessment: "FY2026 Boston Property Assessment by PID: owner, owner-occupancy, year, units, building beds/baths, heating, parking, assessed value.",
    routing: "OSRM foot profile for routed walking distance/minutes to the nearest MBTA station and to BU.",
    ratings: "no single score; price vs 0.25-mi same-bed comps or a neighbourhood benchmark; commute ranks routed walk to BU; maintenance ranks violations per unit vs the neighbourhood; daily-life ranks pilot amenities.",
    states: "records_found | no_records_found | data_unavailable | not_verified | coming_later; unknown is never 0",
  },
  sources: {
    listings: { source: listings.source, period: listings.period, sha256: listings.sha256, coverage: listings.coverage },
    parcels: { source: "City of Boston RentSmart (parcels, coords, records)", file: "backend/data/citywide-parcels.json" },
    assessment: { source: "City of Boston FY2026 Property Assessment", file: "backend/data/assessment-citywide.json" },
    routing: { source: routedTimes.source, capturedAt: routedTimes.capturedAt },
    safmr: { kind: safmr.kind, effectiveDate: safmr.effectiveDate },
  },
  caveats: [
    "A verified match means the nearest parcel centroid is within 40 m and the ZIP matches; MAPC points are still approximate.",
    "RentSmart reports carry no open/closed status, so open counts are null, not 0.",
    "Building beds/baths/heating describe the parcel's building, not necessarily the exact rental unit.",
    "Commute is routed walking time; transit travel time is not modelled yet.",
    "Daily-life amenities are only loaded for the four pilot areas today.",
  ],
  counts: {
    listings: objects.length,
    neighborhoods: Object.keys(byNeighborhood).length,
    byNeighborhood: Object.fromEntries(Object.entries(byNeighborhood).map(([k, v]) => [k, v.length])),
    verifiedMatches: objects.filter((o) => o.parcel.match === "verified").length,
    withOwner: objects.filter((o) => o.nearestParcel.ownerOfRecord?.state === "records_found").length,
    withYearBuilt: objects.filter((o) => o.nearestParcel.yearBuilt?.state === "records_found").length,
    withUnits: objects.filter((o) => o.nearestParcel.unitsInBuilding?.state === "records_found").length,
    withPriceRating: objects.filter((o) => o.ratings.price.score !== null).length,
    withCommute: objects.filter((o) => o.commute.state === "records_found").length,
    withFairRent: objects.filter((o) => o.fairRent.state === "records_found").length,
    flagged: objects.filter((o) => o.flags.length).length,
  },
  byNeighborhood,
};

await writeFile("src/data/listings-evidence.json", JSON.stringify(out, null, 2) + "\n");
await recordManifest("listing-evidence", {
  label: "NestQ per-listing evidence (citywide, derived)",
  sourceUrl: "https://github.com/VedantKejariwal/xc475Codebase/blob/mvp2/scripts/refresh-listing-evidence.mjs",
  license: "Derived from committed inputs; each keeps its own license (MAPC, City of Boston PDDL, HUD, OpenStreetMap ODbL).",
  retrievedAt: out.capturedAt,
  observedAt: listings.period,
  inputs: ["src/data/listings-snapshot.json", "backend/data/citywide-parcels.json", "backend/data/assessment-citywide.json", "backend/data/safmr.json", "backend/data/routed-times.json", "backend/data/buildings.json"],
  file: "src/data/listings-evidence.json",
});
console.log(JSON.stringify(out.counts, null, 2));
