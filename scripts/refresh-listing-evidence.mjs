import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { recordManifest } from "./lib/manifest.mjs";
import { slug } from "./refresh-neighborhoods.mjs";

/**
 * @summary Builds one evidence object per MAPC listing (all Boston) and writes it three ways:
 *   full per-neighbourhood files for the browser, a small index, and a slim file for the API.
 * Syntax: offline script (no network). `read()` loads committed JSON; `??` supplies a fallback
 *   only for null/undefined; every measured value is an object carrying a `state`.
 * Logic: joins each listing to (a) the parcel MAPC itself named, checked against the City parcel
 *   the point falls in (backend/data/listing-buildings.json), (b) that building's FY2026 tax
 *   record and RentSmart history, (c) HUD fair rent for the ZIP, (d) routed walk and bike times
 *   to seven destinations and the nearest T stop, (e) parks, cafes and groceries, (f) a quiet
 *   proxy and (g) the neighbourhood's police-report context. Category scores are ranks against
 *   peers; they are never combined into one number. Unknown is never 0: a value that no source
 *   states is null with a state. A listing whose pin MAPC could not place on a parcel gets NO
 *   building record at all (state not_verified), because its pin can be hundreds of metres off.
 * Connection: inputs are written by import-listings.mjs, build-building-index.mjs,
 *   import-commute.mjs, import-commute-destinations.mjs, import-context-layers.mjs,
 *   import-acs.mjs and download-footprints.mjs. Outputs: public/evidence/<area>.json (fetched on
 *   demand by src/data/listingEvidence.ts), public/evidence/index.json and neighborhoods.json,
 *   and src/data/listings-evidence.json (slim; read by backend/datasets.mjs for
 *   /api/listings/:id). Run with `npm run refresh:listings`.
 */
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const optional = async (p) => {
  try {
    return await read(p);
  } catch {
    return null;
  }
};
const [listings, matches, safmr, routedTimes, buildingsDoc, safety, acs, parksDoc, geo] = await Promise.all([
  read("src/data/listings-snapshot.json"),
  read("backend/data/listing-buildings.json"),
  read("backend/data/safmr.json"),
  read("backend/data/routed-times.json"),
  read("backend/data/buildings.json"),
  read("backend/data/safety-context.json"),
  read("backend/data/acs-context.json"),
  read("backend/data/parks.json"),
  read("backend/data/neighborhoods.json"),
]);
const routedById = routedTimes.byId;
const destMeta = routedTimes.destinationsMeta ?? null;

/**
 * @summary Featured areas and their OSM cafe/grocery files.
 * Syntax: FEATURED is a Set of display names; the amenity files are optional per area.
 * Logic: daily-life (cafes + shops within 0.5 mi) is only scored where an amenity extract exists;
 *   everywhere else it says coming_later. Parks are citywide (City Open Space) and separate.
 * Connection: backend/data/footprints/<area>-amenities.geojson (download-footprints.mjs;
 *   back-bay via scripts/import-area-amenities.mjs).
 */
const FEATURED = new Set(["Allston", "Brighton", "Fenway", "Back Bay"]);
const AMENITY_AREAS = { allston: "Allston", brighton: "Brighton", fenway: "Fenway", "mission-hill": "Mission Hill", "back-bay": "Back Bay" };
const areasWithAmenities = new Set();
const amenities = [];
for (const [s, name] of Object.entries(AMENITY_AREAS)) {
  const fc = await optional(`backend/data/footprints/${s}-amenities.geojson`);
  if (!fc) continue;
  areasWithAmenities.add(name);
  for (const ft of fc.features) amenities.push({ kind: ft.properties.kind, name: ft.properties.name, longitude: ft.geometry.coordinates[0], latitude: ft.geometry.coordinates[1] });
}
const DAILY_LIFE_M = 804.672;
const RADIUS_M = 402.336;
const MIN_COMPS = 8;
function metres(aLon, aLat, bLon, bLat) {
  const r = Math.PI / 180, R = 6371000;
  const dLat = (bLat - aLat) * r, dLon = (bLon - aLon) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
const zip5 = (z) => (z ? String(z).trim().slice(0, 5) : null);
function nearestOf(items, lon, lat) {
  let best = null, bestD = Infinity;
  for (const it of items) {
    const d = metres(lon, lat, it.longitude, it.latitude);
    if (d < bestD) (bestD = d), (best = it);
  }
  return best && { item: best, distanceM: Math.round(bestD) };
}
/**
 * @summary 1–10 rank of a value among peers. invert: lower value → higher score.
 * Syntax: share of peers strictly below the value, mapped linearly to 1..10 and rounded.
 * Logic: used for price (cheaper is higher), commute (shorter is higher) and daily life (more
 *   places is higher, `directScore`). Peers always include the listing itself.
 * Connection: ratings.* below; the same idea as scripts/build-building-index.mjs toScore().
 */
function invertScore(value, peers) {
  const s = [...peers].sort((a, b) => a - b);
  const pct = s.filter((v) => v < value).length / (s.length - 1 || 1);
  return Math.max(1, Math.min(10, Math.round((1 - pct) * 9 + 1)));
}
function directScore(value, peers) {
  const s = [...peers].sort((a, b) => a - b);
  const pct = s.filter((v) => v < value).length / (s.length - 1 || 1);
  return Math.max(1, Math.min(10, Math.round(pct * 9 + 1)));
}
const col = buildingsDoc.columns;
const bidx = (n) => col.indexOf(n);
const strByParcel = new Map(
  buildingsDoc.rows.map((row) => [
    String(row[bidx("propertyId")]).replace(/^parcel-/, ""),
    { problemProperty: row[bidx("problemProperty")] === "Y", openViolationCount: Number(row[bidx("openViolationCount")]) || 0, violationsLast6Months: Number(row[bidx("violationsLast6Months")]) || 0, unitsInBuilding: Number(row[bidx("unitsInBuilding")]) || null },
  ]),
);
const homes = listings.homes;
const areaIdByName = Object.fromEntries(geo.neighborhoods.features.map((f) => [f.properties.name, f.properties.id]));
const walkCountAll = homes.map((h) => amenities.filter((a) => metres(h.listing.longitude, h.listing.latitude, a.longitude, a.latitude) <= DAILY_LIFE_M).length);
const buWalkAll = homes.map((h) => routedById[h.id]?.commuteToBU?.walkMin).filter((v) => v != null);
const valued = (value, source, extra = {}) => (value === null || value === undefined ? { value: null, state: "data_unavailable", ...extra } : { value, state: "records_found", source, ...extra });
const ASSESS = "City of Boston Property Assessment FY2026";

const objects = homes.map((home) => {
  const { longitude: lon, latitude: lat } = home.listing;
  const area = home.area;
  const areaId = areaIdByName[area] ?? slug(area);
  const m = matches.byListing[home.id] ?? { matchBasis: "none", building: null, reports: null, listingContext: null };
  const b = m.building;
  const zipMatch = !!(b?.zip && zip5(home.listing.zip) && b.zip === zip5(home.listing.zip));
  /**
   * Syntax: three booleans decide the match label.
   * Logic: verified = MAPC's parcel id AND the map point agree on one City parcel, AND the
   *   listing's ZIP equals the tax record's ZIP. MAPC-only → approximate. No MAPC parcel → none.
   * Connection: drives every `state` on building fields and the wording of flags.
   */
  const verified = m.matchBasis === "mapc_parcel_and_point" && zipMatch;
  const matchConfidence = m.parcelId ? (verified ? "verified" : "approximate") : "none";
  const recState = verified ? "records_found" : "not_verified";
  const pinNote = m.parcelId ? null : `MAPC gave no parcel for this listing; its map pin is approximate${m.pinSharedBy > 1 ? ` (shared by ${m.pinSharedBy} listings)` : ""}.`;
  const pinState = m.parcelId ? "records_found" : "not_verified";
  const str = m.parcelId ? strByParcel.get(m.parcelId) : null;
  const rs = m.reports;

  // Price: peers by distance (only meaningful when the pin is a real parcel) and by area.
  const comps = homes.filter((h) => h !== home && h.beds === home.beds && metres(lon, lat, h.listing.longitude, h.listing.latitude) <= RADIUS_M);
  const areaComps = homes.filter((h) => h !== home && h.beds === home.beds && h.area === area);
  const priceRating = !m.parcelId
    ? { score: null, state: "not_verified", note: "No 0.25-mile comparison: " + pinNote }
    : comps.length >= MIN_COMPS
      ? { score: invertScore(home.rent, [...comps.map((c) => c.rent), home.rent]), basis: `vs ${comps.length} listings within 0.25 mi, ${home.beds}BR`, state: "records_found" }
      : { score: null, state: "not_enough_data", have: comps.length, need: MIN_COMPS };
  const priceArea =
    areaComps.length >= 3
      ? { score: invertScore(home.rent, [...areaComps.map((c) => c.rent), home.rent]), basis: `vs ${areaComps.length} ${home.beds}BR listings in ${area}`, medianRent: median(areaComps.map((c) => c.rent)), state: "records_found" }
      : { score: null, state: "not_enough_data", have: areaComps.length };
  const zip = zip5(home.listing.zip) || b?.zip || null;
  const fmr = zip && safmr.zips[zip] ? safmr.zips[zip][String(home.beds)] : null;
  const fairRent = fmr
    ? { zip, hudSafmr: fmr, deltaPct: Math.round(((home.rent - fmr) / fmr) * 100), state: "records_found" }
    : { zip, hudSafmr: null, deltaPct: null, state: zip ? "data_unavailable" : "not_verified" };

  // Nearby: routed T stop; straight-line park, cafe, grocery, major road.
  const hasAmenities = areasWithAmenities.has(area);
  const nearCafe = hasAmenities ? nearestOf(amenities.filter((a) => a.kind === "cafe"), lon, lat) : null;
  const nearGrocery = hasAmenities ? nearestOf(amenities.filter((a) => a.kind === "supermarket" || a.kind === "convenience"), lon, lat) : null;
  const walkCount = hasAmenities ? amenities.filter((a) => metres(lon, lat, a.longitude, a.latitude) <= DAILY_LIFE_M).length : null;
  const routed = routedById[home.id] || null;
  const ctx = m.listingContext;
  const destinations = {};
  for (const [id, d] of Object.entries(routed?.destinations ?? {}))
    destinations[id] = { name: d.name, walk: d.walk ?? null, bike: d.bike ?? null, transit: null, state: d.walk || d.bike ? pinState : "data_unavailable" };

  // Maintenance + flags come from the matched building only.
  const maintenance = b?.maintenance ? { ...b.maintenance, peers: undefined, state: b.maintenance.score === null ? b.maintenance.state : recState } : { score: null, state: m.parcelId ? "data_unavailable" : "not_verified", note: pinNote ?? undefined };
  const matchNote = verified ? "Record for the matched building. A report is not a repair status." : "approximate match: the record may belong to a neighbouring building. A report is not a repair status.";
  const flags = [];
  if (str?.problemProperty) flags.push({ type: "problem_property", severity: "high", evidence: "City problem-property designation on the matched parcel", source: "City of Boston Short-Term Rental Eligibility", note: matchNote + " A designation, not a repair status." });
  for (const f of b?.flags ?? []) flags.push({ ...f, note: matchNote });

  const quietSrc = b?.quiet?.score != null && m.parcelId ? b.quiet : m.quietAtListing ? { score: m.quietAtListing.score, basis: `${m.quietAtListing.roadDistM} m from the nearest major road and ${m.quietAtListing.noiseReports} noise reports within ${matches.noiseRadiusM} m, ranked among Boston residential buildings` } : null;
  const sa = safety.areas[areaId] ?? null;
  const units = b?.units ?? str?.unitsInBuilding ?? null;

  return {
    listingId: home.id,
    title: home.title,
    neighborhood: area,
    neighborhoodId: areaId,
    isPilotArea: FEATURED.has(area),
    rent: home.rent,
    beds: home.beds,
    baths: null,
    location: { lon, lat, precision: "approximate", pinSharedBy: m.pinSharedBy ?? 1, note: pinNote },
    outboundUrl: b?.address && verified ? `https://www.zillow.com/homes/for_rent/${encodeURIComponent(`${b.address}, Boston, MA ${b.zip ?? ""}`.trim())}/` : `https://www.zillow.com/homes/for_rent/${encodeURIComponent(area + ", Boston, MA")}/`,
    outboundLabel: b?.address && verified ? `See current listings for ${b.address}` : `See current ${area} rentals`,
    originalPost: home.listing.url || null,
    streetViewUrl: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`,
    observedDate: home.listing.observedAt,
    availability: { value: null, state: "not_verified", note: `Advertised ${listings.period}; it may no longer be available.` },
    parcel: { parcelId: m.parcelId ?? null, pid: m.parcelId ?? null, match: matchConfidence, basis: m.matchBasis, mapcParcelId: m.mapcParcelId ?? null, insideParcel: m.insideParcel ?? null, distanceM: m.centroidDistM ?? null, zipMatch },
    nearestParcel: b
      ? {
          verified,
          matchConfidence,
          distanceM: m.centroidDistM,
          address: valued(b.address, ASSESS),
          buildingType: valued(b.type, ASSESS),
          landUse: valued(b.landUseDesc, ASSESS),
          ownerOfRecord: b.owner ? { value: b.owner, state: "records_found", source: ASSESS, note: "owner of record is not the responsible party" } : { value: null, state: b.ownerNote ? "records_found" : "data_unavailable", note: b.ownerNote ?? undefined, source: b.ownerNote ? ASSESS : undefined },
          ownerOccupied: b.ownerOccupied === null ? { value: null, state: b.isCondo ? "records_found" : "data_unavailable", note: b.isCondo && b.ownerOccupiedUnits !== null ? `${b.ownerOccupiedUnits} of ${b.condoUnitRecords} condo units are owner-occupied` : undefined } : { value: b.ownerOccupied, state: "records_found", source: ASSESS },
          unitsInBuilding: units ? { value: units, state: "records_found", source: b.units ? ASSESS : "City of Boston Short-Term Rental Eligibility" } : { value: null, state: b.unitsRange ? "records_found" : "data_unavailable", note: b.unitsRange ? `${b.unitsRange} units (the tax class gives a range, not a count)` : undefined },
          yearBuilt: valued(b.yearBuilt ?? home.listing.yearBuilt ?? null, b.yearBuilt ? ASSESS : "MAPC"),
          yearRemodeled: valued(b.yearRemodel, ASSESS),
          heating: valued(b.heat, ASSESS, { note: "building record, not a specific unit" }),
          airConditioning: valued(b.ac, ASSESS, { note: "building record, not a specific unit" }),
          parking: valued(b.parking, ASSESS),
          buildingBeds: valued(b.bedrooms, ASSESS, { note: "whole building, not this unit" }),
          buildingBaths: valued(b.fullBaths !== null ? b.fullBaths + 0.5 * (b.halfBaths ?? 0) : null, ASSESS, { note: "whole building, not this unit" }),
          condition: valued(b.condition, ASSESS, { note: "assessor's overall condition grade" }),
          livingAreaSqFt: valued(b.livingAreaSqFt, ASSESS),
          assessedValue: valued(b.assessedValue, ASSESS),
          problemProperty: str ? { value: str.problemProperty, state: "records_found", source: "City of Boston Short-Term Rental Eligibility" } : { value: null, state: "data_unavailable" },
          strOpenViolations: str ? { value: str.openViolationCount, last6Months: str.violationsLast6Months, state: "records_found" } : { value: null, last6Months: null, state: "data_unavailable" },
        }
      : { verified: false, matchConfidence, state: m.parcelId ? "no_records_found" : "not_verified", note: pinNote ?? "The matched parcel has no tax record in the FY2026 file." },
    records: {
      rentsmart: !m.parcelId
        ? { total: null, state: "not_verified", note: pinNote }
        : rs
          ? { total: rs.total, byType: rs.byType, violationsSince: matches.maintenanceWindowStart, violationsInWindow: rs.violationsInWindow, openCount: null, latestDate: rs.latest, earliestDate: rs.earliest, recent: rs.recent, source: "City of Boston RentSmart", period: matches.rentsmartPeriod, state: recState, note: "The source has no open/closed status. Enforcement violations are mostly trash and sidewalk tickets." }
          : { total: 0, state: "no_records_found", source: "City of Boston RentSmart", period: matches.rentsmartPeriod, note: "No report on this parcel in the period; not proof of condition." },
    },
    fairRent,
    commute: routed?.commuteToBU
      ? { destination: routed.commuteToBU.destination, routedMin: routed.commuteToBU.walkMin, distM: routed.commuteToBU.distM, mode: "walk", state: pinState, source: "OSRM foot (OpenStreetMap)", destinations, transitNote: "Bus and subway minutes are not available yet (no keyless source).", note: pinNote ?? undefined }
      : { destination: "BU Charles River Campus", routedMin: null, mode: "walk", state: "data_unavailable", destinations },
    nearby: {
      tStop: routed?.walkToNearestTStop ? { name: routed.walkToNearestTStop.name, distM: routed.walkToNearestTStop.distM, walkMin: routed.walkToNearestTStop.walkMin, state: pinState, source: "OSRM foot (OpenStreetMap)" } : { state: "data_unavailable" },
      cafe: nearCafe ? { name: nearCafe.item.name, distM: nearCafe.distanceM, walkMin: null, state: pinState, note: "OSM; straight-line" } : { state: hasAmenities ? "no_records_found" : "coming_later" },
      grocery: nearGrocery ? { name: nearGrocery.item.name, kind: nearGrocery.item.kind, distM: nearGrocery.distanceM, walkMin: null, state: pinState, note: "OSM; straight-line" } : { state: hasAmenities ? "no_records_found" : "coming_later" },
      park: ctx?.park ? { name: ctx.park.name, kind: ctx.park.type, acres: ctx.park.acres, distM: ctx.park.distM, walkMin: null, state: pinState, note: "City of Boston Open Space; straight-line to the park edge" } : { state: "data_unavailable" },
      majorRoad: ctx?.majorRoad ? { name: ctx.majorRoad.name, kind: ctx.majorRoad.class, distM: ctx.majorRoad.distM, state: pinState, note: "MassDOT Road Inventory; straight-line" } : { state: "data_unavailable" },
      noiseReports: ctx ? { value: ctx.noiseReports, radiusM: matches.noiseRadiusM, window: matches.noiseWindow, state: pinState, note: "311 and police noise reports; a report is not a sound measurement" } : { value: null, state: "data_unavailable" },
      amenitiesWithin800m: walkCount,
    },
    ratings: {
      basis: "no single score; each category vs comparables or a benchmark",
      price: priceRating,
      priceAreaBenchmark: priceArea,
      maintenance,
      commute: routed?.commuteToBU ? { score: invertScore(routed.commuteToBU.walkMin, buWalkAll), basis: "routed walk to BU vs other listings", state: pinState } : { score: null, state: "data_unavailable" },
      quiet: quietSrc ? { score: quietSrc.score, basis: quietSrc.basis, state: "not_verified", note: "A proxy from road class and complaints, not a sound measurement." } : { score: null, state: "data_unavailable" },
      dailyLife: hasAmenities ? { score: directScore(walkCount, walkCountAll.filter((v) => v > 0)), basis: `${walkCount} cafes/shops within 0.5 mi`, state: pinState, note: "OSM amenities; straight-line" } : { score: null, state: "coming_later", note: "amenity extract not loaded for this area yet" },
      safety: sa?.score?.score != null ? { score: sa.score.score, basis: sa.score.basis, state: "not_verified", provisional: true, scope: "neighborhood", note: "Neighbourhood-level rank of police reports per resident; not about this building or street. Flagged for team and ethics review." } : { score: null, state: sa ? sa.score.state : "data_unavailable", scope: "neighborhood", note: sa?.score?.note },
    },
    safetyContext: sa ? { areaId, window: safety.window, counts: sa.counts, per1000: sa.per1000, vsCityMedian: sa.vsCityMedian ?? null, state: sa.state, source: safety.source } : { areaId, state: "data_unavailable" },
    flags,
    evidenceRollup: verified ? "verified_building" : m.parcelId ? "approximate_building" : "listing_only",
  };
});
function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
}

const byNeighborhood = {};
for (const o of objects) (byNeighborhood[o.neighborhood] ??= []).push(o);
const capturedAt = new Date().toISOString();
const count = (fn) => objects.filter(fn).length;
const counts = {
  listings: objects.length,
  neighborhoods: Object.keys(byNeighborhood).length,
  byNeighborhood: Object.fromEntries(Object.entries(byNeighborhood).map(([k, v]) => [k, v.length])),
  verifiedMatches: count((o) => o.parcel.match === "verified"),
  approximateMatches: count((o) => o.parcel.match === "approximate"),
  noParcelMatch: count((o) => o.parcel.match === "none"),
  withOwner: count((o) => o.nearestParcel.ownerOfRecord?.value),
  withYearBuilt: count((o) => o.nearestParcel.yearBuilt?.value),
  withUnits: count((o) => o.nearestParcel.unitsInBuilding?.value),
  withPriceRating: count((o) => o.ratings.price.score !== null),
  withAreaPriceRating: count((o) => o.ratings.priceAreaBenchmark.score !== null),
  withMaintenance: count((o) => o.ratings.maintenance.score !== null),
  withCommute: count((o) => o.commute.routedMin !== null),
  withAllDestinations: count((o) => Object.keys(o.commute.destinations).length === 7),
  withFairRent: count((o) => o.fairRent.state === "records_found"),
  withPark: count((o) => o.nearby.park.distM != null),
  withDailyLife: count((o) => o.ratings.dailyLife.score !== null),
  withQuiet: count((o) => o.ratings.quiet.score !== null),
  withSafety: count((o) => o.ratings.safety.score !== null),
  flagged: count((o) => o.flags.length),
};
const sources = {
  listings: { source: listings.source, period: listings.period, sha256: listings.sha256, coverage: listings.coverage },
  parcelsAndReports: { source: "City of Boston Parcels 2025 + RentSmart", capturedAt: matches.builtAt, period: matches.rentsmartPeriod },
  buildings: { source: ASSESS + " (and Short-Term Rental Eligibility flags)", observedAt: buildingsDoc.observedAt ?? null, builtAt: matches.builtAt },
  assessment: { source: ASSESS, file: "backend/data/listing-buildings.json" },
  routing: { source: routedTimes.source, capturedAt: routedTimes.capturedAt, destinations: destMeta },
  safmr: { kind: safmr.kind, effectiveDate: safmr.effectiveDate },
  safety: { source: safety.source, window: safety.window, caveats: safety.caveats },
  parks: { source: parksDoc.source },
  acs: { source: acs.source, asOf: acs.asOf },
};
const method = {
  states: "records_found | no_records_found | data_unavailable | not_verified | coming_later | not_enough_data. Unknown is never 0.",
  parcelMatch: "verified = MAPC's parcel id and the listing's map point agree on one City parcel AND the ZIP codes match. MAPC parcel only = approximate. No MAPC parcel = none: no building record is attached.",
  ratings: "Each category is a 1-10 rank against peers (10 is best for the renter). There is no overall score.",
  maintenance: `Violation records since ${matches.maintenanceWindowStart} vs buildings of the same size class in the same neighbourhood (or Boston when fewer than 30 peers).`,
  quiet: "Proxy: distance to the nearest major road + noise reports within 250 m. Always not_verified.",
  safety: "Neighbourhood rank of police-reported violent + property incidents per 1,000 residents. Provisional; flagged for review.",
  commute: "OSRM foot and bike network times from the listing pin. No transit times.",
};
const meta = { schemaVersion: 2, capturedAt, builtBy: "scripts/refresh-listing-evidence.mjs", unit: "one evidence object per MAPC listing, all Boston neighbourhoods", pilotAreas: [...FEATURED], method, sources, counts };

// ---- Write 1: full per-neighbourhood files + index (served statically, fetched on demand) --
const outDir = "public/evidence";
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const files = {};
for (const [name, list] of Object.entries(byNeighborhood)) {
  const id = areaIdByName[name] ?? slug(name);
  const body = JSON.stringify({ schemaVersion: 2, capturedAt, neighborhood: name, neighborhoodId: id, listings: list });
  await writeFile(`${outDir}/${id}.json`, body);
  files[name] = { id, file: `evidence/${id}.json`, listings: list.length, bytes: Buffer.byteLength(body) };
}
await writeFile(`${outDir}/index.json`, JSON.stringify({ ...meta, files }));
/**
 * @summary Neighbourhood context for every Boston planning area in one small file.
 * Syntax: Object.fromEntries over the planning features; each block keeps its own state.
 * Logic: safety counts + provisional score, real ACS measures and the listing sample's median
 *   rent by bedroom count, so a page (or the persona review) can describe an area without the API.
 * Connection: public/evidence/neighborhoods.json → src/data/listingEvidence.ts loadAreaContext().
 */
const areaContext = Object.fromEntries(
  geo.neighborhoods.features.map((f) => {
    const id = f.properties.id;
    const list = byNeighborhood[f.properties.name] ?? [];
    const byBeds = {};
    for (const o of list) (byBeds[o.beds] ??= []).push(o.rent);
    return [id, { name: f.properties.name, featured: FEATURED.has(f.properties.name), listings: list.length, medianRentByBeds: Object.fromEntries(Object.entries(byBeds).filter(([, v]) => v.length >= 3).map(([k, v]) => [k, { median: median(v), n: v.length }])), safety: safety.areas[id] ?? null, census: acs.areas?.[id] ? { overlap: acs.areas[id].overlap, measures: acs.areas[id].measures } : null }];
  }),
);
await writeFile(`${outDir}/neighborhoods.json`, JSON.stringify({ schemaVersion: 1, capturedAt, listingsPeriod: listings.period, safety: { source: safety.source, sourceUrl: safety.sourceUrl, window: safety.window, groups: safety.groups, cityMedianPer1000: safety.cityMedianPer1000, caveats: safety.caveats }, census: { source: acs.source, asOf: acs.asOf, method: acs.method, note: acs.sourceNote ?? null }, areas: areaContext }));

// ---- Write 2: slim file for the API (Worker stays small) ----------------------------------
/**
 * @summary Keeps only what /api/listings/:id returns (priceAssessment + nearbyParcel) and cards.
 * Syntax: object spread with the heavy members replaced or dropped.
 * Logic: the full objects live in public/evidence; the slim copy drops recent report text,
 *   per-destination commute times and long notes so the Worker bundle stays under its limit.
 * Connection: backend/datasets.mjs → backend/api.mjs listingEvidence(); backend/listings.test.mjs.
 */
const SLIM_PARCEL = new Set(["verified", "matchConfidence", "distanceM", "state", "address", "buildingType", "landUse", "ownerOfRecord", "ownerOccupied", "unitsInBuilding", "yearBuilt", "problemProperty", "strOpenViolations"]);
const bare = (v) => (v && typeof v === "object" && "state" in v ? { ...v, source: undefined, note: undefined } : v);
const scoreOnly = (r) => ({ score: r.score, state: r.state, ...(r.provisional ? { provisional: true } : {}), ...(r.have !== undefined ? { have: r.have, need: r.need } : {}) });
const slim = (o) => ({
  listingId: o.listingId,
  neighborhood: o.neighborhood,
  observedDate: o.observedDate,
  location: { precision: o.location.precision },
  parcel: { parcelId: o.parcel.parcelId, match: o.parcel.match, basis: o.parcel.basis, distanceM: o.parcel.distanceM },
  nearestParcel: Object.fromEntries(Object.entries(o.nearestParcel).filter(([k]) => SLIM_PARCEL.has(k)).map(([k, v]) => [k, bare(v)])),
  records: { rentsmart: { total: o.records.rentsmart.total, violationsInWindow: o.records.rentsmart.violationsInWindow, latestDate: o.records.rentsmart.latestDate, state: o.records.rentsmart.state } },
  fairRent: o.fairRent,
  nearby: { tStop: bare(o.nearby.tStop), cafe: bare(o.nearby.cafe), grocery: bare(o.nearby.grocery), park: bare(o.nearby.park) },
  ratings: { price: o.ratings.price, priceAreaBenchmark: o.ratings.priceAreaBenchmark, maintenance: scoreOnly(o.ratings.maintenance), commute: scoreOnly(o.ratings.commute), quiet: scoreOnly(o.ratings.quiet), dailyLife: scoreOnly(o.ratings.dailyLife), safety: scoreOnly(o.ratings.safety) },
  flags: o.flags.map((f) => ({ type: f.type, severity: f.severity, evidence: f.evidence, source: f.source, note: f.note })),
  evidenceRollup: o.evidenceRollup,
});
const slimDoc = { ...meta, slim: true, slimNote: "Sources and notes for each field are in the full files and in `sources`; the slim copy drops them to keep the Worker small.", fullFiles: "public/evidence/<neighborhoodId>.json", byNeighborhood: Object.fromEntries(Object.entries(byNeighborhood).map(([k, v]) => [k, v.map(slim)])) };
await writeFile("src/data/listings-evidence.json", JSON.stringify(slimDoc) + "\n");
// Logic: a few-kB summary the app can import directly (dates, sources, counts) without pulling
//   in any listing rows. Connection: src/data/listingEvidence.ts evidenceMeta.
await writeFile("src/data/evidence-meta.json", JSON.stringify({ ...meta, files }, null, 1) + "\n");
await recordManifest("listing-evidence", {
  label: "NestQ per-listing evidence (citywide, derived)",
  sourceUrl: "https://github.com/VedantKejariwal/xc475Codebase/blob/mvp2/scripts/refresh-listing-evidence.mjs",
  license: "Derived from committed inputs; each keeps its own license (MAPC, City of Boston PDDL, HUD, OpenStreetMap ODbL, MassDOT, U.S. Census Bureau).",
  retrievedAt: capturedAt,
  observedAt: listings.period,
  inputs: ["src/data/listings-snapshot.json", "backend/data/listing-buildings.json", "backend/data/safmr.json", "backend/data/routed-times.json", "backend/data/buildings.json", "backend/data/safety-context.json", "backend/data/acs-context.json", "backend/data/parks.json"],
  file: "src/data/listings-evidence.json",
  fullFiles: Object.values(files).map((f) => "public/" + f.file),
});
console.log(JSON.stringify(counts, null, 2));
