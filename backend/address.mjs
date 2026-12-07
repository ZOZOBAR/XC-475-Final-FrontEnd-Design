/**
 * @summary Address lookup over the citywide building index (public/buildings/<zip>.json).
 * Syntax: pure functions, no I/O: the caller fetches index.json and the ZIP files and passes
 *   them in, so the same code runs in the browser and in tests.
 * Logic: 1) parseAddress() splits "1079 Commonwealth Ave #3, Boston 02215" into a house number,
 *   a normalised street name and an optional ZIP; street suffixes are normalised to the
 *   assessor's abbreviations (AVENUE → AV, STREET → ST). 2) zipsForStreet() uses the index's
 *   street → ZIP list to decide which ZIP files to load. 3) findBuildings() returns the rows
 *   whose street matches and whose number equals the query or falls inside the row's number
 *   range ("145-155"). 4) rowToBuilding() turns a column-array row into a named object with a
 *   state on every value. No fuzzy guess is returned as a match: near misses come back
 *   separately as `suggestions`.
 * Connection: src/data/buildingLookup.ts (fetching + caching); index written by
 *   scripts/build-building-index.mjs; tests in backend/address.test.mjs.
 */
const SUFFIX = {
  AVENUE: "AV", AVE: "AV", AV: "AV", STREET: "ST", STR: "ST", ST: "ST", ROAD: "RD", RD: "RD", BOULEVARD: "BL", BLVD: "BL", BL: "BL",
  DRIVE: "DR", DR: "DR", PLACE: "PL", PL: "PL", COURT: "CT", CT: "CT", TERRACE: "TE", TERR: "TE", TER: "TE", TE: "TE", LANE: "LA", LN: "LA", LA: "LA",
  PARKWAY: "PW", PKWY: "PW", PW: "PW", SQUARE: "SQ", SQ: "SQ", HIGHWAY: "HW", HWY: "HW", HW: "HW", CIRCLE: "CI", CIR: "CI", CI: "CI", WAY: "WY", WY: "WY", PARK: "PK", PK: "PK",
  CRESCENT: "CR", CRES: "CR", CR: "CR", ROW: "RO", RO: "RO", WHARF: "WH", WH: "WH", EXTENSION: "EX", EXT: "EX",
};
const DIRECTION = { NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W", N: "N", S: "S", E: "E", W: "W" };
/**
 * @summary Normalises a street name the way the assessor's file writes it.
 * Syntax: upper-case, punctuation removed, last word mapped through SUFFIX.
 * Logic: "Commonwealth Avenue" → "COMMONWEALTH AV"; "St. Botolph Street" → "ST BOTOLPH ST";
 *   a leading "WEST" becomes "W" only when another word follows.
 * Connection: parseAddress() and the suggestion matcher.
 */
export function normalizeStreet(name) {
  const words = String(name ?? "").toUpperCase().replace(/[.,#]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return "";
  if (words.length > 1 && SUFFIX[words[words.length - 1]]) words[words.length - 1] = SUFFIX[words[words.length - 1]];
  if (words.length > 2 && DIRECTION[words[0]]) words[0] = DIRECTION[words[0]];
  return words.join(" ");
}
/**
 * @summary Splits a typed address into { number, street, zip, unit }.
 * Syntax: one regular expression for the leading house number (digits, optional letter or
 *   "-range"); the ZIP is any 5-digit group starting with 02; unit markers (#, APT, UNIT) and
 *   city/state words are dropped.
 * Logic: returns null when there is no street word, so the caller can ask for a fuller address
 *   instead of searching on nothing.
 * Connection: findBuildings(); the address box on the lookup page.
 */
export function parseAddress(input) {
  let s = String(input ?? "").slice(0, 160).toUpperCase().replace(/\s+/g, " ").trim();
  if (!s) return null;
  const zip = /\b(02\d{3})(?:-\d{4})?\b/.exec(s)?.[1] ?? null;
  s = s.replace(/\b02\d{3}(?:-\d{4})?\b/g, " ");
  // Logic: a unit marker must be a whole word ("APT 4", "#3"), so street names that merely start
  // with one ("Stephen", "Stellman", "Unity", "Apthorp") are left alone. City and state words are
  // dropped only at the end ("… Boston MA"), so "Massachusetts Ave" and "Boston St" survive.
  const unit = /(?:#\s*|\b(?:APT|UNIT|SUITE|STE)\b\.?\s*)([A-Z0-9-]+)/.exec(s)?.[1] ?? null;
  s = s.replace(/(?:#\s*|\b(?:APT|UNIT|SUITE|STE)\b\.?\s*)[A-Z0-9-]+/g, " ");
  s = s.split(",")[0].replace(/\s+/g, " ").trim().replace(/(?:\s+(?:BOSTON|MASSACHUSETTS|MA|USA))+$/, "").trim();
  const m = /^(\d+)[A-Z]?(?:\s*-\s*\d+[A-Z]?)?\s+(.+)$/.exec(s);
  const street = normalizeStreet(m ? m[2] : s);
  if (!street || /^\d+$/.test(street)) return null;
  return { number: m ? Number(m[1]) : null, street, zip, unit };
}
/**
 * @summary Which ZIP files hold a street (exact name first, else names that start with it).
 * Syntax: index.streets is { "COMMONWEALTH AV": ["02134", "02215", …] }.
 * Logic: an exact street match wins; otherwise up to 8 prefix matches are offered as suggestions
 *   and no ZIP is loaded for them until the user picks one.
 * Connection: src/data/buildingLookup.ts decides what to fetch from this.
 */
/* Syntax: a WeakMap caches, per index object, a Map from normalised street name to the index's
     own spelling. Logic: the index spells a few suffixes in full ("E INDIA ROW", "SEAPORT BLVD")
     while a typed address is normalised ("E INDIA RO", "SEAPORT BL"); comparing both in
     normalised form finds the street, and `street` in the answer is the index's spelling, which
     is what the rows carry. Connection: zipsForStreet() below; callers pass `street` on to
     findBuildings(). */
const spellings = new WeakMap();
function indexSpelling(index, street) {
  if (index.streets[street]) return street;
  let map = spellings.get(index);
  if (!map) {
    map = new Map(Object.keys(index.streets).map((k) => [normalizeStreet(k), k]));
    spellings.set(index, map);
  }
  return map.get(street) ?? null;
}
export function zipsForStreet(index, parsed) {
  const street = indexSpelling(index, parsed.street);
  const exact = street ? index.streets[street] : null;
  const zips = exact ? (parsed.zip && exact.includes(parsed.zip) ? [parsed.zip] : exact) : [];
  const first = parsed.street.split(" ")[0];
  const suggestions = exact ? [] : Object.keys(index.streets).filter((s) => s.startsWith(first)).slice(0, 8);
  return { zips, suggestions, street: street ?? parsed.street };
}
const titleCase = (s) => String(s).toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
/**
 * @summary Turns one index row (array) into a named building object with states.
 * Syntax: zips each value with `columns`; `v(value, note)` wraps it as { value, state }.
 * Logic: null → data_unavailable; a unit RANGE is reported as a note, never as a number; counts
 *   of zero reports are no_records_found (we looked and found none), not unknown.
 * Connection: returned by findBuildings(); adaptable to backend/persona.mjs through
 *   buildingAsEvidence() below.
 */
export function rowToBuilding(columns, row, index) {
  const r = Object.fromEntries(columns.map((c, i) => [c, row[i]]));
  const v = (value, extra = {}) => (value === null || value === undefined ? { value: null, state: "data_unavailable", ...extra } : { value, state: "records_found", ...extra });
  const order = index?.rsByTypeOrder ?? [];
  const byType = r.rsByType ? Object.fromEntries(order.map((k, i) => [k, r.rsByType[i]]).filter(([, n]) => n > 0)) : {};
  return {
    id: r.id,
    address: r.address,
    street: r.street,
    numberFrom: r.stNum ? Number(String(r.stNum).replace(/\D/g, "")) || null : null,
    numberTo: r.stNum2 ? Number(String(r.stNum2).replace(/\D/g, "")) || null : null,
    location: { lat: r.lat, lon: r.lon, precision: "parcel centre" },
    neighborhoodId: r.area,
    buildingType: v(r.type),
    unitsInBuilding: r.units ? v(r.units) : { value: null, state: r.unitsRange ? "records_found" : "data_unavailable", note: r.unitsRange ? `${r.unitsRange} units (the tax class gives a range)` : undefined },
    ownerOfRecord: r.owner ? v(r.owner, { note: "owner of record is not the responsible party" }) : { value: null, state: r.ownerNote ? "records_found" : "data_unavailable", note: r.ownerNote ?? undefined },
    ownerOccupied: r.ownerOccupied === null ? { value: null, state: r.ownerOccupiedUnits !== null ? "records_found" : "data_unavailable", note: r.ownerOccupiedUnits !== null ? `${r.ownerOccupiedUnits} condo units are owner-occupied` : undefined } : v(r.ownerOccupied),
    yearBuilt: v(r.yearBuilt),
    yearRemodeled: v(r.yearRemodel),
    heating: v(r.heat, { note: "building record, not a specific unit" }),
    airConditioning: v(r.ac),
    parking: v(r.parking),
    buildingBeds: v(r.bedrooms, { note: "whole building, not one unit" }),
    condition: v(r.condition),
    assessedValue: v(r.assessedValue),
    records: { rentsmart: r.rsTotal ? { total: r.rsTotal, byType, latestDate: r.rsLatest, violationsInWindow: r.violationsInWindow, violationsSince: index?.maintenanceWindowStart ?? null, state: "records_found", note: "A report is not a repair status; the source has no open/closed field." } : { total: 0, state: "no_records_found", note: "No report in the period; not proof of condition." } },
    ratings: {
      maintenance: r.maintenanceScore === null ? { score: null, state: "not_enough_data" } : { score: r.maintenanceScore, state: "records_found", basis: `${r.violationsInWindow} violation record${r.violationsInWindow === 1 ? "" : "s"} since ${index?.maintenanceWindowStart ?? "the start of the file"} vs ${r.maintenancePeers?.[0]} ${String(r.type).toLowerCase()} buildings in ${r.maintenancePeers?.[1]}` },
      quiet: r.quietScore === null ? { score: null, state: "data_unavailable" } : { score: r.quietScore, state: "not_verified", basis: `${r.roadDistM} m from the nearest major road and ${r.noiseReports} noise reports within ${index?.noiseRadiusM ?? 250} m`, note: "A proxy, not a sound measurement." },
    },
    nearby: {
      tStop: r.tStopName ? { name: r.tStopName, distM: r.tStopDistM, walkMin: null, state: "not_verified", note: "straight line from the parcel centre" } : { state: "data_unavailable" },
      park: r.parkName ? { name: r.parkName, distM: r.parkDistM, state: "not_verified", note: "straight line to the park edge" } : { state: "data_unavailable" },
      majorRoad: r.roadName || r.roadDistM !== null ? { name: r.roadName ? titleCase(r.roadName) : null, kind: r.roadClass, distM: r.roadDistM, state: "not_verified" } : { state: "data_unavailable" },
      noiseReports: { value: r.noiseReports, radiusM: index?.noiseRadiusM ?? 250, window: index?.sources?.noise?.window ?? null, state: "not_verified" },
    },
    flags: (r.flags ?? []).map((type) => ({ type, source: "RentSmart", note: "An observation, not a verdict. A report is not a repair status." })),
  };
}
/**
 * @summary Finds buildings for a parsed address inside already-loaded ZIP files.
 * Syntax: `files` = [{ zip, columns, rows }]; returns { matches, sameStreet, parsed }.
 * Logic: exact = same street and the number equals the row's number or lies inside its
 *   "from-to" range on the same odd/even side. With no number, the street's buildings are listed
 *   (capped at 50). Nothing outside the street is ever returned as a match.
 * Connection: src/data/buildingLookup.ts lookupAddress().
 */
export function findBuildings(index, files, parsed) {
  const matches = [];
  const sameStreet = [];
  for (const f of files) {
    const iStreet = f.columns.indexOf("street"), iNum = f.columns.indexOf("stNum"), iNum2 = f.columns.indexOf("stNum2");
    for (const row of f.rows) {
      if (row[iStreet] !== parsed.street) continue;
      const from = Number(String(row[iNum] ?? "").replace(/\D/g, "")) || null;
      const to = Number(String(row[iNum2] ?? "").replace(/\D/g, "")) || null;
      const hit = parsed.number !== null && from !== null && (parsed.number === from || (to !== null && parsed.number >= Math.min(from, to) && parsed.number <= Math.max(from, to) && parsed.number % 2 === from % 2));
      if (hit) matches.push(rowToBuilding(f.columns, row, index));
      else if (sameStreet.length < 50) sameStreet.push({ id: row[f.columns.indexOf("id")], address: row[f.columns.indexOf("address")], zip: f.zip });
    }
  }
  return { parsed, matches, sameStreet: matches.length ? [] : sameStreet };
}
/**
 * @summary Presents a looked-up building in the listing-evidence shape the persona review reads.
 * Syntax: straight-line km to each destination is computed here from the parcel centre.
 * Logic: an address lookup has no asking rent and no routed times, so those parts say
 *   data_unavailable / not_verified; everything else maps one to one. `area` is the neighbourhood
 *   block from public/evidence/neighborhoods.json (safety + census), optional.
 * Connection: lets backend/persona.mjs explainListing()/reviewListing() run for any address.
 */
export function buildingAsEvidence(b, area, destinations = []) {
  const km = (d) => {
    const r = Math.PI / 180;
    const x = (d.longitude - b.location.lon) * r * Math.cos(b.location.lat * r), y = (d.latitude - b.location.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  };
  const s = area?.safety;
  return {
    listingId: "building-" + b.id,
    title: b.address,
    neighborhood: area?.name ?? b.neighborhoodId,
    neighborhoodId: b.neighborhoodId,
    rent: null,
    beds: null,
    parcel: { parcelId: b.id, match: "verified", basis: "address_lookup" },
    nearestParcel: { verified: true, matchConfidence: "verified", address: { value: b.address, state: "records_found" }, buildingType: b.buildingType, unitsInBuilding: b.unitsInBuilding, ownerOfRecord: b.ownerOfRecord, ownerOccupied: b.ownerOccupied, yearBuilt: b.yearBuilt, yearRemodeled: b.yearRemodeled, heating: b.heating },
    records: { rentsmart: { ...b.records.rentsmart, earliestDate: b.records.rentsmart.violationsSince ?? null } },
    fairRent: { zip: null, hudSafmr: null, deltaPct: null, state: "data_unavailable" },
    commute: { routedMin: null, state: "not_verified", destinations: Object.fromEntries(destinations.map((d) => [d.id, { name: d.name, walk: null, bike: null, straightKm: Number(km(d).toFixed(1)), state: "not_verified" }])) },
    nearby: b.nearby,
    ratings: { ...b.ratings, safety: s?.score?.score != null ? { score: s.score.score, basis: s.score.basis, state: "not_verified", provisional: true, scope: "neighborhood" } : { score: null, state: "data_unavailable" }, dailyLife: { score: null, state: "coming_later" }, priceAreaBenchmark: { score: null, state: "data_unavailable" } },
    safetyContext: s ? { per1000: s.per1000, vsCityMedian: s.vsCityMedian ?? null, counts: s.counts, state: s.state, window: area?.safetyWindow ?? null } : { state: "data_unavailable" },
    flags: b.flags.map((f) => ({ ...f, evidence: "violation records above 9 in 10 comparable buildings" })),
  };
}

/**
 * @summary Finds a typed address among the parcels that are not residential buildings.
 * Syntax: `file` is public/buildings/other.json ({ columns, rows }); rows are arrays read by
 *   column position; the number test is the same range rule as findBuildings().
 * Logic: used only when the residential index has no building at the address. A match is a
 *   college, dorm, commercial or industrial parcel: the caller shows the City's land use, the
 *   owner of record and the year built, and says no rental-building details exist for it.
 *   A ZIP typed by the visitor narrows the result when it matches any row.
 * Connection: scripts/build-other-parcels.mjs writes the file; src/data/buildingLookup.ts calls
 *   this; backend/address.test.mjs covers it.
 */
export function findOtherParcels(file, parsed) {
  if (!file || !parsed || parsed.number === null) return [];
  const c = (name) => file.columns.indexOf(name);
  const iStreet = c("street"), iNum = c("stNum"), iNum2 = c("stNum2");
  const hits = [];
  for (const row of file.rows) {
    if (row[iStreet] !== parsed.street) continue;
    const from = Number(String(row[iNum] ?? "").replace(/\D/g, "")) || null;
    const to = Number(String(row[iNum2] ?? "").replace(/\D/g, "")) || null;
    if (from === null) continue;
    if (parsed.number === from || (to !== null && parsed.number >= Math.min(from, to) && parsed.number <= Math.max(from, to)))
      hits.push({
        id: row[c("id")],
        address: row[c("address")],
        zip: row[c("zip")] ?? null,
        landUse: row[c("landUse")] || null,
        ownerOfRecord: row[c("owner")] ?? null,
        yearBuilt: row[c("yearBuilt")] ?? null,
        reports: row[c("rsTotal")] ?? 0,
        latestReport: row[c("rsLatest")] ?? null,
      });
  }
  const inZip = parsed.zip ? hits.filter((h) => h.zip === parsed.zip) : [];
  return inZip.length ? inZip : hits;
}
