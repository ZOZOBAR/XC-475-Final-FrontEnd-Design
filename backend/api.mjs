import { pointInBbox, haversineKm, validPoint, centroidOfGeometry } from "./geo.mjs";
const unknowns = [
  "Current rent and listing availability unknown.",
  "Reports do not establish repair status, safety or landlord responsibility.",
  "Quietness and travel times unknown.",
];
/**
 * @summary Error type for bad client input (unknown area, invalid dates, bbox, pagination...).
 * Syntax: `class InputError extends Error {}` is an empty subclass; `instanceof InputError` tells
 *   it apart from unexpected failures.
 * Logic: route() and its helpers throw it with a human-readable message for the caller.
 * Connection: backend/server.mjs and backend/worker.mjs turn it into HTTP 400 (other errors become
 *   500/503); src/data/localApi.ts rewraps it as "Check the selected filters." Tests assert on it.
 */
export class InputError extends Error {}
export const rentSmartResourceId = "dc615ff7-2ff3-416a-922b-f0f334f085d0";
/**
 * @summary The five data statuses every evidence block can carry (Design System V1 §05).
 * Syntax: a frozen object of string constants; callers write STATUS.found instead of a literal.
 * Logic: records_found = a completed query returned rows; no_records_found = the source covers
 *   the area and a completed query returned nothing; data_unavailable = the source does not cover
 *   the area or is not connected; not_verified = a value exists but a required join/verification
 *   is missing; coming_later = planned, not built.
 * Connection: block() below stamps one of these on each response section. The frontend
 *   StatusLabel component (src/components/StatusLabel.tsx) maps them to Siyu's four phrases.
 */
export const STATUS = Object.freeze({
  found: "records_found",
  none: "no_records_found",
  unavailable: "data_unavailable",
  unverified: "not_verified",
  later: "coming_later",
});
/**
 * @summary Wraps one data section in the shared status contract.
 * Syntax: default parameter values (`= null`) and an options object with destructuring defaults,
 *   so `block(STATUS.later)` is valid and fills every field with null.
 * Logic: returns { status, asOf, source, note, data } in a fixed order. `asOf` is the observation
 *   or capture date the data is valid for, `source` is {id,label,url} or null, `note` is a short
 *   human caveat, `data` is the payload or null.
 * Connection: used by the evaluation, reports, buildings and context routes. Existing routes
 *   (/api/charts, /api/neighborhoods/:id, /api/compare, /api/listings) keep their flat shape and
 *   only gain status/asOf/source at the top level so no caller breaks.
 */
export function block(status, data = null, { asOf = null, source = null, note = null } = {}) {
  return { status, asOf, source, note, data };
}
const sourceRef = (s) => (s ? { id: s.id, label: s.label, url: s.url } : null);
const namedSource = (data, id) => sourceRef(data.sources.find((s) => s.id === id));
const listingSource = (snapshot) => ({
  id: "mapc",
  label: snapshot.source,
  url: snapshot.sourceUrl,
});
/**
 * @summary Turns an area name ("South End") into its URL id ("south-end").
 * Syntax: regex `[^a-z0-9]+` with the `g` flag replaces every run of other characters with "-";
 *   `-$` strips one trailing dash.
 * Logic: lower-case, dash-join, trim the end, so listing areas compare to neighborhood ids.
 * Connection: used inside this file by rentalMarket() and the /api/listings coverage check.
 */
export const areaSlug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
/**
 * @summary Normalizes a street address for exact matching across datasets.
 * Syntax: regex `[^a-z0-9]+` replaces every run of punctuation/space with one space.
 * Logic: lower-case, strip punctuation, collapse whitespace, trim. No abbreviation expansion, so
 *   "St" and "Street" stay different: a conservative match that never over-joins.
 * Connection: scripts/import-buildings.mjs stores this form as `normalized`; /api/buildings
 *   normalizes the query the same way. A listing without a street address is never matched.
 */
export const normalizeAddress = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
/**
 * @summary Input limits and small parsers shared by every route (security review A1, A3–A7).
 * Syntax: `MAX_VALUE` / `MAX_ID` are length caps; `CONTROL` is a regex class for ASCII control
 *   characters (NUL, tab, newline, DEL); `DECIMAL` and `COORDINATE` accept plain decimal digits
 *   only, so "0x10", "1e1" and " 5 " are rejected even though `Number()` would convert them.
 *   `ROUTES` is a frozen list of the route families this build serves.
 * Logic: reject anything oversized or oddly encoded up front with InputError (HTTP 400), so no
 *   route ever works on a value it did not expect. `knownArea()` is the one allow-list check for
 *   neighborhood ids (26 planning polygons plus Brookline). `coordinatePair()` parses
 *   "longitude,latitude" strictly. `decodeId()` turns a malformed percent-escape into a 400
 *   instead of the URIError that used to surface as a 500/503.
 * Connection: used by filters(), numberParam() and route() below. /api/health returns ROUTES so
 *   the website (src/data/api.ts) can tell which routes a hosted API serves before calling it;
 *   an older Worker without the field is answered from the bundled snapshot instead.
 */
const MAX_VALUE = 200;
const MAX_ID = 120;
const MAX_PATH = 256;
const CONTROL = /[\u0000-\u001f\u007f]/;
const DECIMAL = /^\d{1,9}(\.\d{1,6})?$/;
const COORDINATE = /^-?\d{1,3}(\.\d{1,20})?$/;
export const ROUTES = Object.freeze([
  "health",
  "map",
  "neighborhoods",
  "evaluation",
  "context",
  "charts",
  "reports",
  "buildings",
  "geocode",
  "distance",
  "compare",
  "fit",
  "properties",
  "listings",
]);
/**
 * @summary Response headers every API answer carries, in one place for both servers.
 * Syntax: a frozen plain object, spread into each server's own header object with `...`.
 * Logic: `nosniff` stops a browser guessing a different content type; `Referrer-Policy` keeps
 *   the request URL out of any onward request; the CSP says a JSON answer may load nothing and
 *   may not be framed, and `X-Frame-Options` says the same to older browsers. None of these
 *   change a response body.
 * Connection: backend/server.mjs imports it; backend/worker.mjs reads it by name because
 *   scripts/build-api-worker.mjs concatenates this file ahead of worker.mjs.
 */
export const SECURITY_HEADERS = Object.freeze({
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
});
const knownArea = (data, id) =>
  id === "brookline" ||
  data.neighborhoods.features.some((n) => n.properties.id === id);
function coordinatePair(raw) {
  const parts = String(raw ?? "").split(",");
  if (parts.length !== 2 || !parts.every((v) => COORDINATE.test(v.trim())))
    return null;
  return parts.map(Number);
}
function decodeId(raw) {
  if (raw.length > MAX_ID) throw new InputError("Invalid id");
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new InputError("Invalid id");
  }
}
/**
 * @summary Parses and validates the query-string filters shared by every route.
 * Syntax: `for (const [key, value] of url.searchParams)` walks every key/value pair, including
 *   repeats; a `Set` remembers keys already seen; regexes do the format checks.
 * Logic: unknown keys, repeated keys, values over 200 characters and control characters are
 *   rejected first (the message never echoes the input back). Then neighborhood is checked
 *   against the allow-list, dates must be real YYYY-MM-DD days in order, type must exist in the
 *   data, and bbox must be four plain decimals forming a valid west,south,east,north box.
 * Connection: called first by route(), so every route (and the Worker, the local server and the
 *   browser fallback, which all run route()) rejects bad input the same way with InputError.
 */
function filters(url, data) {
  const allowed = [
    "neighborhood",
    "from",
    "to",
    "type",
    "bbox",
    "q",
    "areas",
    "point",
    "destination",
    "area",
    "budget",
    "beds",
    "limit",
    "offset",
    "address",
    "sample",
    "quality",
  ];
  const seen = new Set();
  for (const [key, value] of url.searchParams) {
    if (!allowed.includes(key)) throw new InputError("Unsupported filter");
    if (seen.has(key)) throw new InputError("Repeated filter");
    seen.add(key);
    if (value.length > MAX_VALUE || CONTROL.test(value))
      throw new InputError("Invalid filter value");
  }
  const neighborhood = url.searchParams.get("neighborhood");
  if (neighborhood && !knownArea(data, neighborhood))
    throw new InputError("Unknown neighborhood");
  const from = url.searchParams.get("from") || null,
    to = url.searchParams.get("to") || null;
  for (const date of [from, to])
    if (
      date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date)
    )
      throw new InputError("Use valid YYYY-MM-DD dates");
  if (from && to && from > to) throw new InputError("Date range is reversed");
  const type = url.searchParams.get("type") || null;
  if (type && !data.reports.some((r) => r.type === type))
    throw new InputError("Unknown report type");
  let bbox = null;
  if (url.searchParams.has("bbox")) {
    if (
      url.searchParams
        .get("bbox")
        .split(",")
        .some((v) => !COORDINATE.test(v.trim()))
    )
      throw new InputError("Invalid bbox");
    bbox = url.searchParams.get("bbox").split(",").map(Number);
    if (
      bbox.length !== 4 ||
      !validPoint(bbox.slice(0, 2)) ||
      !validPoint(bbox.slice(2)) ||
      bbox[0] > bbox[2] ||
      bbox[1] > bbox[3]
    )
      throw new InputError("Invalid bbox");
  }
  return { neighborhood, from, to, type, bbox };
}
/**
 * @summary Reads one numeric query parameter with bounds.
 * Syntax: `raw === null` means the key is absent (use the fallback); `DECIMAL.test()` accepts
 *   plain decimal digits only, so empty, negative, hex ("0x10"), exponent ("1e1") and padded
 *   values throw InputError, which the servers turn into HTTP 400.
 * Logic: shared by /api/listings and /api/reports so both reject negatives and oversized values
 *   the same way. Integer checks are done by the caller where they matter.
 * Connection: hoisted out of the listings branch so the record explorer can reuse it.
 */
function numberParam(url, key, fallback, max) {
  const raw = url.searchParams.get(key);
  if (raw === null) return fallback;
  if (!DECIMAL.test(raw)) throw new InputError("Invalid " + key);
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > max)
    throw new InputError("Invalid " + key);
  return n;
}
/**
 * @summary Summarizes RentSmart reports for the parsed filters: count, monthly and type breakdowns.
 * Syntax: `counts(key)` groups rows into a Map keyed by `key(r)` and returns sorted
 *   `{ label, value }` pairs; `dates.at(-1)` is the last item; `??` defaults to null.
 * Logic: check the area is in data.coverage, filter by area/date range/type, then return status
 *   (unavailable / found / none), the source period and counts. Outside coverage, counts are null/[].
 * Connection: route() serves it as /api/charts and inside /api/neighborhoods/:id, /api/compare and
 *   the evaluation response; the frontend charts read `monthly` and `types`.
 */
export function evidence(data, f) {
  const covered = !f.neighborhood || data.coverage.includes(f.neighborhood);
  const rows = data.reports.filter(
    (r) =>
      (!f.neighborhood || r.neighborhoodId === f.neighborhood) &&
      (!f.from || r.date >= f.from) &&
      (!f.to || r.date <= f.to) &&
      (!f.type || r.type === f.type),
  );
  const counts = (key) =>
    [
      ...rows.reduce(
        (m, r) => m.set(key(r), (m.get(key(r)) || 0) + 1),
        new Map(),
      ),
    ]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, value]) => ({ label, value }));
  const dates = data.reports
    .filter((r) => !f.neighborhood || r.neighborhoodId === f.neighborhood)
    .map((r) => r.date)
    .sort();
  return {
    // Status contract (added fields; everything below is unchanged).
    status: !covered
      ? STATUS.unavailable
      : rows.length
        ? STATUS.found
        : STATUS.none,
    asOf: data.capturedAt,
    source: namedSource(data, "rentsmart"),
    capturedAt: data.capturedAt,
    filters: f,
    coverage: covered
      ? "Source records available"
      : "Unknown: neighborhood outside imported evidence coverage",
    period: { earliest: dates[0] ?? null, latest: dates.at(-1) ?? null },
    count: covered ? rows.length : null,
    monthly: covered ? counts((r) => r.date.slice(0, 7)) : [],
    types: covered ? counts((r) => r.type) : [],
    unit: "RentSmart source records, not unique incidents or properties",
    sources: data.sources.filter((s) => s.id === "rentsmart"),
    unknowns,
  };
}
/**
 * @summary Looks up a property by id, once per snapshot object.
 * Syntax: WeakMap keys on the `data.properties` array itself, so a reloaded snapshot gets a fresh
 *   index and the old one is garbage-collected.
 * Logic: builds Map(id -> property) lazily on first use.
 * Connection: the Worker bundle replaces each report's address/parcel/coordinates with a
 *   `propertyId` (scripts/build-api-worker.mjs) to stay under the size limit; resolveReport()
 *   reads them back through this index so /api/reports returns the same fields everywhere.
 */
const propertyIndexes = new WeakMap();
function propertyIndex(data) {
  if (!propertyIndexes.has(data.properties))
    propertyIndexes.set(
      data.properties,
      new Map(data.properties.map((p) => [p.id, p])),
    );
  return propertyIndexes.get(data.properties);
}
function resolveReport(data, r) {
  const p = r.propertyId ? propertyIndex(data).get(r.propertyId) : null;
  return {
    address: r.address ?? p?.address ?? null,
    parcelId: r.parcelId ?? p?.parcelId ?? null,
    longitude: r.longitude ?? p?.longitude ?? null,
    latitude: r.latitude ?? p?.latitude ?? null,
  };
}
/**
 * @summary Record explorer query shared by /api/reports and the evaluation `records` block.
 * Syntax: `Number(b.id) - Number(a.id)` is a numeric tiebreak so order is stable across pages;
 *   `encodeURIComponent(JSON.stringify({_id}))` builds the CKAN filter exactly as the Landlord
 *   lab's RecordCard does.
 * Logic: apply the shared neighborhood/date/type filters plus an optional address substring `q`;
 *   sort newest first; page with limit/offset; attach a per-record CKAN link. `owner` is never
 *   included because backend/data has no verified FY2026 assessment join, so every row carries
 *   ownerStatus "not_verified"; RentSmart has no repair field, so repairStatus is "not_provided".
 * Connection: records come from backend/data/neighborhoods.json `reports`. Uncovered areas return
 *   status data_unavailable with total null (unknown is not zero).
 */
export function reportItems(data, f, { q = null, limit = 25, offset = 0 } = {}) {
  const covered = !f.neighborhood || data.coverage.includes(f.neighborhood);
  const source = data.sources.find((s) => s.id === "rentsmart");
  const resourceId = source?.resourceId ?? rentSmartResourceId;
  const base = {
    status: STATUS.unavailable,
    asOf: data.capturedAt,
    source: sourceRef(source),
    unit: "RentSmart source records, not unique incidents or properties",
    limit,
    offset,
  };
  if (!covered) return { ...base, total: null, items: [], nextOffset: null };
  const needle = q ? q.toLowerCase() : null;
  const rows = data.reports
    .filter(
      (r) =>
        (!f.neighborhood || r.neighborhoodId === f.neighborhood) &&
        (!f.from || r.date >= f.from) &&
        (!f.to || r.date <= f.to) &&
        (!f.type || r.type === f.type) &&
        (!needle ||
          (resolveReport(data, r).address || "").toLowerCase().includes(needle)),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
  const items = rows.slice(offset, offset + limit).map((r) => ({
    id: r.id,
    date: r.date,
    type: r.type,
    ...resolveReport(data, r),
    neighborhoodId: r.neighborhoodId,
    sourceNeighborhood: r.sourceNeighborhood ?? null,
    sourceUrl:
      "https://data.boston.gov/api/3/action/datastore_search?resource_id=" +
      resourceId +
      "&filters=" +
      encodeURIComponent(JSON.stringify({ _id: Number(r.id) })),
    ownerStatus: STATUS.unverified,
    repairStatus: "not_provided",
  }));
  return {
    ...base,
    status: rows.length ? STATUS.found : STATUS.none,
    total: rows.length,
    items,
    nextOffset: offset + limit < rows.length ? offset + limit : null,
  };
}
const median = (sorted) =>
  sorted.length
    ? sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
    : null;
/**
 * @summary Fills missing months with zero between the first and last observed month.
 * Syntax: Date.UTC avoids time-zone drift; `padStart(2, "0")` keeps "2025-03" format.
 * Logic: the raw monthly series skips months with no rows, which makes a chart look like the
 *   period is shorter than it is. Densifying makes gaps visible as zero bars.
 * Connection: only the evaluation endpoint uses this; /api/charts keeps its sparse series.
 */
function densify(monthly, earliest, latest) {
  if (!earliest || !latest) return monthly;
  const have = new Map(monthly.map((m) => [m.label, m.value]));
  const out = [];
  let [y, m] = earliest.slice(0, 7).split("-").map(Number);
  const end = latest.slice(0, 7);
  for (;;) {
    const label = y + "-" + String(m).padStart(2, "0");
    out.push({ label, value: have.get(label) ?? 0 });
    if (label >= end) break;
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
/**
 * @summary Rental-market block from the MAPC listing snapshot.
 * Syntax: `Array.from({ length: 5 }, (_, beds) => ...)` builds the 0–4 bedroom buckets.
 * Logic: filter the MAPC snapshot (every eligible Boston listing for the month) to this area and
 *   summarise each bedroom bucket (n, min, median, max). A bucket under five rows is too thin to
 *   call a benchmark, so the block is then `not_verified`. Areas with no listing in the snapshot
 *   are `data_unavailable`. The HUD SAFMR benchmark is attached when backend/data/safmr.json and
 *   zip-areas.json are loaded, otherwise benchmark is null with benchmarkStatus coming_later.
 * Connection: feeds the "Rental market" at-a-glance card on the Neighborhoods page.
 */
function rentalMarket(data, id) {
  const snapshot = data.listings;
  if (!snapshot)
    return block(STATUS.later, null, { note: "Listing snapshot not loaded." });
  const source = listingSource(snapshot);
  const areas = new Set(snapshot.homes.map((h) => areaSlug(h.area)));
  if (!areas.has(id))
    return block(STATUS.unavailable, null, {
      asOf: snapshot.period,
      source,
      note:
        "No MAPC listing in this month's snapshot for this area (" +
        areas.size +
        " Boston areas have listings).",
    });
  const homes = snapshot.homes.filter((h) => areaSlug(h.area) === id);
  const byBeds = Array.from({ length: 5 }, (_, beds) => {
    const rents = homes
      .filter((h) => h.beds === beds)
      .map((h) => h.rent)
      .sort((a, b) => a - b);
    return {
      beds,
      n: rents.length,
      min: rents[0] ?? null,
      median: median(rents),
      max: rents.at(-1) ?? null,
    };
  });
  const benchmark = safmrBenchmark(data, id);
  const sample = byBeds.some((b) => b.n < 5);
  return block(
    !homes.length ? STATUS.none : sample ? STATUS.unverified : STATUS.found,
    {
      byBeds,
      period: snapshot.period,
      examples: homes.length,
      benchmark: benchmark.data,
      benchmarkStatus: benchmark.status,
      benchmarkNote: benchmark.note,
    },
    {
      asOf: snapshot.period,
      source,
      note: sample
        ? "Some bedroom counts have fewer than five listings: a dated sample, not a market rate. Current availability unknown."
        : "Dated listing examples; current availability unknown.",
    },
  );
}
/**
 * @summary HUD FY2027 Small Area FMR benchmark for one planning area.
 * Syntax: `Object.fromEntries` turns [beds, value] pairs back into {0: .., 4: ..}.
 * Logic: zip-areas.json gives each pilot area the ZIPs that overlap it with a weight (share of
 *   the area's sampled points in that ZIP). The benchmark is the weight-averaged SAFMR per
 *   bedroom count, rounded to whole dollars, with every per-ZIP value kept for audit. A SAFMR is
 *   a voucher payment standard, never an asking rent, and the note says so.
 * Connection: safmr.json and zip-areas.json are produced by scripts/import-safmr.mjs. Missing
 *   files mean coming_later; an area with no ZIP weights means data_unavailable.
 */
function safmrBenchmark(data, id) {
  const { safmr, zipAreas } = data;
  if (!safmr || !zipAreas)
    return block(STATUS.later, null, {
      note: "HUD SAFMR import not loaded yet.",
    });
  const weights = zipAreas.areas?.[id];
  if (!weights?.length)
    return block(STATUS.unavailable, null, {
      asOf: safmr.effectiveDate,
      note: "No ZIP crosswalk for this area.",
    });
  const rows = weights
    .map((w) => ({ ...w, values: safmr.zips[w.zip] ?? null }))
    .filter((w) => w.values);
  if (!rows.length)
    return block(STATUS.unavailable, null, { asOf: safmr.effectiveDate });
  const total = rows.reduce((s, w) => s + w.weight, 0);
  const values = Object.fromEntries(
    [0, 1, 2, 3, 4].map((beds) => [
      beds,
      Math.round(
        rows.reduce((s, w) => s + w.weight * w.values[beds], 0) / total,
      ),
    ]),
  );
  return block(
    STATUS.found,
    {
      kind: safmr.kind,
      area: safmr.areaName,
      effectiveDate: safmr.effectiveDate,
      zips: rows.map((w) => w.zip),
      values,
      byZip: rows.map((w) => ({
        zip: w.zip,
        weight: Number((w.weight / total).toFixed(3)),
        values: w.values,
      })),
      method: zipAreas.method,
    },
    {
      asOf: safmr.effectiveDate,
      source: { id: "hud-safmr", label: safmr.source, url: safmr.sourceUrl },
      note: "HUD voucher payment standard by ZIP, weighted by ZIP overlap with the planning area. Not an asking rent or market median.",
    },
  );
}
/**
 * @summary Straight-line commute block.
 * Syntax: `haversineKm(a, b)` is the existing great-circle helper; `toFixed(2)` then Number()
 *   rounds to two decimals.
 * Logic: distance from the planning-area centroid to each destination in destinations.json.
 *   travelMinutes stays null because no routing source is approved, so the block is not_verified.
 * Connection: destinations.json is written by scripts/import-destinations.mjs with OSM ids.
 */
function commute(data, centroid) {
  const d = data.destinations;
  if (!d)
    return block(STATUS.later, null, { note: "Destinations file not loaded." });
  const source = { id: "osm-nominatim", label: d.source, url: d.sourceUrl };
  if (!centroid)
    return block(STATUS.unavailable, null, {
      asOf: d.retrievedAt,
      source,
      note: "No planning polygon for this area, so no centroid to measure from.",
    });
  return block(
    STATUS.unverified,
    {
      from: { longitude: centroid[0], latitude: centroid[1], method: "planning-area centroid" },
      destinations: d.items.map((x) => ({
        id: x.id,
        name: x.name,
        km: Number(haversineKm(centroid, [x.longitude, x.latitude]).toFixed(2)),
        travelMinutes: null,
        osmUrl: x.osmUrl,
      })),
    },
    {
      asOf: d.retrievedAt,
      source,
      note: "Straight-line distance; routed travel time coming later.",
    },
  );
}
/**
 * @summary Transit block: stations inside the polygon plus the three nearest to the centroid.
 * Syntax: `.map(...).sort((a, b) => a.km - b.km).slice(0, 3)` ranks by distance.
 * Logic: `count` is the MBTA stations whose point falls inside this planning polygon (the join
 *   done at import). `nearest` ignores boundaries because the closest station can sit just
 *   across the line. Zero stations inside is no_records_found, not unavailable, because the MBTA
 *   source covers all of Boston.
 * Connection: amenities come from backend/data/neighborhoods.json (MBTA V3 stations).
 */
function transit(data, id, centroid) {
  const source = namedSource(data, "mbta");
  if (!centroid)
    return block(STATUS.unavailable, null, {
      asOf: data.capturedAt,
      source,
      note: "Outside Boston planning boundaries; MBTA station join not available.",
    });
  const inside = data.amenities.filter((a) => a.neighborhoodId === id);
  const nearest = data.amenities
    .map((a) => ({
      id: a.id,
      name: a.name,
      neighborhoodId: a.neighborhoodId,
      km: Number(haversineKm(centroid, [a.longitude, a.latitude]).toFixed(2)),
    }))
    .sort((a, b) => a.km - b.km)
    .slice(0, 3);
  return block(
    inside.length ? STATUS.found : STATUS.none,
    {
      count: inside.length,
      stations: nearest,
      inside: inside.map((a) => ({ id: a.id, name: a.name })),
    },
    {
      asOf: data.capturedAt,
      source,
      note: "Stations only (not every bus stop); straight-line distance from the planning-area centroid.",
    },
  );
}
/**
 * @summary Census ACS context blocks for one area (Step 6.3).
 * Syntax: `Object.entries(area.measures).map(([key, measure]) => [key, block(...)])` rebuilds an
 *   object with one Block per measure.
 * Logic: acs-context.json (scripts/import-acs.mjs) stores, per planning area, the tract-weighted
 *   values and `overlap` = the share of the area covered by tracts that were used. Under 60%
 *   overlap the join is too loose, so every measure is not_verified. Without the file (the Census
 *   API now requires a key) the response is coming_later, honestly.
 * Connection: served at /api/neighborhoods/:id/context and embedded in the evaluation response.
 */
function acsContext(data, id) {
  const acs = data.acs;
  const asOf = "2020-2024 ACS 5-year";
  if (!acs)
    return {
      status: STATUS.later,
      asOf,
      source: {
        id: "census-acs",
        label: "U.S. Census Bureau, American Community Survey 5-year",
        url: "https://www.census.gov/programs-surveys/acs",
      },
      note: "Census API import not run yet (CENSUS_API_KEY required). Script and workflow are in place.",
      measures: {},
    };
  const source = { id: "census-acs", label: acs.source, url: acs.sourceUrl };
  const area = acs.areas?.[id];
  if (!area)
    return {
      status: STATUS.unavailable,
      asOf: acs.asOf ?? asOf,
      source,
      note: "No tract crosswalk for this area.",
      measures: {},
    };
  const loose = area.overlap < 0.6;
  return {
    status: loose ? STATUS.unverified : STATUS.found,
    asOf: acs.asOf ?? asOf,
    source,
    note: loose
      ? "Tract overlap with the planning area is under 60%; values are indicative only."
      : "Tract values area-weighted to the planning boundary (" + acs.method + ").",
    overlap: area.overlap,
    tracts: area.tracts,
    measures: Object.fromEntries(
      Object.entries(area.measures).map(([key, measure]) => [
        key,
        block(loose ? STATUS.unverified : STATUS.found, measure, {
          asOf: acs.asOf ?? asOf,
          source,
          note: measure.note ?? null,
        }),
      ]),
    ),
  };
}
/**
 * @summary Building facts from the City's Short-Term Rental Eligibility list.
 * Syntax: `startsWith(q + " ")` lets "59 hopedale st" match unit rows like "59 hopedale st 2".
 * Logic: exact normalized match first, then prefix matches, capped at ten rows. Fields are the
 *   City's own flags (problem property, open violations, owner-occupied, units); nothing is
 *   inferred. The dataset's license text is returned verbatim with the block.
 * Connection: buildings.json comes from scripts/import-buildings.mjs (rows bounded to pilot
 *   report-derived addresses). /api/listings/:id attaches this block only when the listing has
 *   a street address, which MAPC rows do not, so there it is not_verified.
 */
const buildingCaches = new WeakMap();
/**
 * @summary Decodes the tuple-encoded buildings file once per snapshot.
 * Syntax: `columns.map((c, i) => [c, row[i]])` zips the header with one tuple; WeakMap caching
 *   keyed on the rows array means the decode happens once per loaded snapshot.
 * Logic: rebuild objects and add `normalized` (lower-case, punctuation-free address) so matching
 *   is done on the same form the import used.
 * Connection: scripts/import-buildings.mjs writes {columns, rows}; buildingMatches() reads this.
 */
function buildingRows(b) {
  if (!buildingCaches.has(b.rows))
    buildingCaches.set(
      b.rows,
      b.rows.map((row) => {
        const o = Object.fromEntries(b.columns.map((c, i) => [c, row[i]]));
        o.normalized = normalizeAddress(o.address);
        return o;
      }),
    );
  return buildingCaches.get(b.rows);
}
function buildingMatches(data, query) {
  const b = data.buildings;
  if (!b)
    return block(STATUS.later, null, {
      note: "Short-Term Rental Eligibility import not loaded yet.",
    });
  const q = normalizeAddress(query);
  const source = { id: "boston-str-eligibility", label: b.source, url: b.sourceUrl };
  const rows = buildingRows(b);
  const exact = rows.filter((r) => r.normalized === q);
  const prefix = rows.filter((r) => r.normalized.startsWith(q + " "));
  const items = [...exact, ...prefix].slice(0, 10);
  return block(
    items.length ? STATUS.found : STATUS.none,
    { query: q, items, license: b.license, attribution: b.attribution },
    {
      asOf: b.observedAt ?? b.retrievedAt,
      source,
      note: "City flags for the address as listed; a flag is not a repair status and an owner-of-record is not responsibility.",
    },
  );
}
/**
 * @summary Finds the per-listing evidence object for one MAPC listing id.
 * Syntax: `Object.values(byNeighborhood).flat()` joins the per-area arrays; a WeakMap keyed on the
 *   loaded file caches the id → object index once per snapshot.
 * Logic: the evidence file is grouped by neighborhood; detail requests need it by listingId.
 * Connection: data.listingEvidence comes from backend/datasets.mjs (src/data/listings-evidence.json,
 *   built by scripts/refresh-listing-evidence.mjs). Used by priceAssessment() and nearbyParcel().
 */
const evidenceIndexes = new WeakMap();
function listingEvidence(data, id) {
  const file = data.listingEvidence;
  if (!file?.byNeighborhood) return null;
  if (!evidenceIndexes.has(file))
    evidenceIndexes.set(
      file,
      new Map(Object.values(file.byNeighborhood).flat().map((o) => [o.listingId, o])),
    );
  return evidenceIndexes.get(file).get(id) ?? null;
}
const evidenceSource = (file) => ({
  id: "listing-evidence",
  label: "NestQ per-listing evidence (MAPC, City parcels + FY2026 assessment, RentSmart, HUD SAFMR, OSM)",
  url: null,
  builtAt: file.capturedAt,
});
/**
 * @summary Price assessment block for /api/listings/:id: rent vs HUD fair rent and vs the area sample.
 * Syntax: `block(status, data, meta)` is the shared status contract defined at the top of this file.
 * Logic: passes through the evidence fields without recomputing them: HUD SAFMR delta for the
 *   listing's ZIP and bedroom count, the 1–10 rank against same-bedroom listings in the area
 *   (higher = lower rent), and the 0.25-mi comparable rank, which says not_enough_data while the
 *   sample is thin. records_found when either real benchmark exists; otherwise data_unavailable.
 *   No evidence file loaded → coming_later, never a guessed number.
 * Connection: route() /api/listings/:id; the Property page reads the same object statically via
 *   src/data/listingEvidence.ts.
 */
function priceAssessment(data, home) {
  const ev = listingEvidence(data, home.id);
  if (!ev)
    return block(STATUS.later, null, {
      note: "Per-listing evidence not built yet (npm run refresh:listings).",
    });
  const area = ev.ratings.priceAreaBenchmark;
  const found = ev.fairRent.state === STATUS.found || area.score !== null;
  return block(
    found ? STATUS.found : STATUS.unavailable,
    {
      rent: home.rent,
      beds: home.beds,
      fairRent: ev.fairRent,
      areaBenchmark: area,
      nearbyComparables: ev.ratings.price,
      scale: "1–10 within peers; higher means lower rent than peers. No single overall score.",
    },
    {
      asOf: data.listingEvidence.sources?.listings?.period ?? null,
      source: evidenceSource(data.listingEvidence),
      note:
        "Benchmarks use the " +
        (data.listingEvidence.counts?.listings ?? "MAPC") +
        "-listing MAPC snapshot for one month and HUD SAFMR FY2027; not an appraisal.",
    },
  );
}
/**
 * @summary Building records for /api/listings/:id, labeled by how the building was matched.
 * Syntax: same block() contract; `matchConfidence` is "verified" | "approximate".
 * Logic: the evidence builder marks a match verified only when MAPC's own parcel id and the
 *   listing's map point agree on one City parcel and the ZIP codes match; then the block is
 *   records_found. A parcel MAPC named without that agreement stays not_verified ("approximate").
 *   When MAPC gave no parcel, the pin is too coarse to attach any building: no_records_found with
 *   a note saying so, never a neighbour's record. The `building` block above is untouched.
 * Connection: route() /api/listings/:id; Property page building section;
 *   scripts/refresh-listing-evidence.mjs sets parcel.match.
 */
function nearbyParcel(data, home) {
  const ev = listingEvidence(data, home.id);
  if (!ev)
    return block(STATUS.later, null, {
      note: "Per-listing evidence not built yet (npm run refresh:listings).",
    });
  const hasParcel = !!ev.parcel.parcelId && ev.parcel.match !== "none";
  const verified = hasParcel && ev.parcel.match === "verified";
  return block(
    !hasParcel ? STATUS.none : verified ? STATUS.found : STATUS.unverified,
    hasParcel
      ? {
          matchConfidence: verified ? "verified" : "approximate",
          verified,
          matchBasis: ev.parcel.basis ?? null,
          distanceM: ev.parcel.distanceM,
          parcelId: ev.parcel.parcelId,
          building: ev.nearestParcel,
          records: ev.records,
          flags: ev.flags,
        }
      : null,
    {
      asOf: data.listingEvidence.sources?.buildings?.observedAt ?? null,
      source: evidenceSource(data.listingEvidence),
      note: !hasParcel
        ? "MAPC gave no parcel for this listing and its map pin is approximate, so no building record is attached."
        : verified
          ? "Building matched by MAPC's parcel id and the listing's map point (same City parcel, same ZIP). A record is not a repair status and an owner of record is not the responsible party."
          : "Building records (approximate match, " +
            ev.parcel.distanceM +
            " m). MAPC names this parcel but the map point does not confirm it; a record is not a repair status and an owner of record is not the responsible party.",
    },
  );
}
/**
 * @summary The one pure API router: maps a URL plus the loaded snapshot to a JSON-ready body.
 * Syntax: `url` is a WHATWG `URL`; `path.match(/^\/api\/...$/)` captures ids from the path.
 * Logic: parse shared filters (may throw InputError), pre-filter properties/amenities by area and
 *   bbox, then branch on the path (/api/listings, health, map, neighborhoods, charts, reports,
 *   buildings, geocode, distance, compare, fit, properties...). Unknown paths or ids return null.
 * Connection: backend/server.mjs (local), backend/worker.mjs (production) and src/data/localApi.ts
 *   (static site) all call it, so every runtime answers identically; null means 404.
 */
export function route(url, data) {
  const f = filters(url, data),
    path = url.pathname;
  // No real route is this long; answer "not found" before any matching work (review A7).
  if (path.length > MAX_PATH) return null;
  const props = data.properties.filter(
    (p) =>
      (!f.neighborhood || p.neighborhoodId === f.neighborhood) &&
      (!f.bbox || pointInBbox([p.longitude, p.latitude], f.bbox)),
  );
  const amenities = data.amenities.filter(
    (p) =>
      (!f.neighborhood || p.neighborhoodId === f.neighborhood) &&
      (!f.bbox || pointInBbox([p.longitude, p.latitude], f.bbox)),
  );
  if (path === "/api/listings" || path.startsWith("/api/listings/")) {
    const snapshot = data.listings;
    if (!snapshot) return null;
    if (path.startsWith("/api/listings/")) {
      const listingId = path.slice(14);
      if (listingId.length > MAX_ID) return null;
      const home = snapshot.homes.find((h) => h.id === listingId);
      if (!home) return null;
      // Building join (Step 6.2): only an exact normalized street address may join. MAPC rows
      // carry no street address, so the block stays not_verified rather than guessing.
      const street = home.listing?.address ?? null;
      return {
        home,
        source: snapshot.source,
        sourceUrl: snapshot.sourceUrl,
        period: snapshot.period,
        coverage: snapshot.coverage,
        status: STATUS.found,
        asOf: snapshot.period,
        building: street
          ? buildingMatches(data, street)
          : block(STATUS.unverified, null, {
              note: "Listing has no verified street address; no building record was joined.",
            }),
        // Syntax: two added blocks; existing fields above keep their names and shapes.
        // Logic: per-listing evidence (price benchmarks; approximate nearby building records).
        // Connection: priceAssessment()/nearbyParcel() above; backend/listings.test.mjs.
        priceAssessment: priceAssessment(data, home),
        nearbyParcel: nearbyParcel(data, home),
      };
    }
    const budget = numberParam(url, "budget", 100000, 100000),
      beds = numberParam(url, "beds", 0, 10),
      limit = numberParam(url, "limit", 100, 100),
      offset = numberParam(url, "offset", 0, 10000);
    if (
      !Number.isInteger(beds) ||
      !Number.isInteger(limit) ||
      !Number.isInteger(offset) ||
      limit < 1
    )
      throw new InputError("Invalid pagination or bedroom count");
    /**
     * @summary Listings held back by the quality rules are left out unless `quality=all`.
     * Syntax: `hiddenBy` is an object keyed by listing id (or empty when the file is absent);
     *   `quality` is an optional query value, only "all" changes anything.
     * Logic: by default the list holds listings with a confirmed building, a plausible rent, a
     *   post from the file's month and no newer duplicate. `quality=all` returns every eligible
     *   MAPC row as before. `/api/listings/<id>` still answers for any id.
     * Connection: src/data/listing-quality.json from scripts/mark-listing-quality.mjs, loaded by
     *   backend/datasets.mjs; src/data/demo.ts applies the same list to the bundled snapshot.
     */
    const qualityParam = url.searchParams.get("quality");
    if (qualityParam !== null && qualityParam !== "all" && qualityParam !== "shown")
      throw new InputError("quality must be all or shown");
    const hiddenBy = qualityParam === "all" ? {} : (data.listingQuality?.hidden ?? {});
    const matches = snapshot.homes.filter(
      (h) =>
        !hiddenBy[h.id] &&
        h.rent <= budget &&
        h.beds >= beds &&
        (!f.neighborhood ||
          h.area.toLowerCase().replaceAll(" ", "-") === f.neighborhood) &&
        (!f.bbox ||
          pointInBbox([h.listing.longitude, h.listing.latitude], f.bbox)),
    );
    const covered =
      !f.neighborhood ||
      snapshot.homes.some((h) => areaSlug(h.area) === f.neighborhood);
    /**
     * @summary Optional `sample=N` (1–10): a small, balanced starter set instead of every match.
     * Syntax: Map counts rows per "area|beds" bucket; rows keep their snapshot order (newest first).
     * Logic: the snapshot now holds every eligible Boston listing (2,492), far more than one
     *   screen can draw. `sample=4` returns up to four newest listings per bedroom count for each
     *   area with imported evidence (data.coverage), which is the set the Explore page showed
     *   when the snapshot itself was that sample. Without `sample` the route is unchanged, so
     *   paging with limit/offset still reaches every listing.
     * Connection: src/data/demo.ts starterHomes() applies the same rule to the bundled snapshot.
     *   Explore (src/App.tsx) no longer requests it: it filters the whole snapshot in the browser
     *   and merges `/api/listings?limit=100` over it.
     */
    const sampleParam = url.searchParams.get("sample");
    let chosen = matches;
    if (sampleParam !== null) {
      const perBucket = numberParam(url, "sample", 4, 10);
      if (!Number.isInteger(perBucket) || perBucket < 1)
        throw new InputError("Invalid sample size");
      const seen = new Map();
      chosen = [];
      for (const id of data.coverage ?? [])
        for (const h of matches) {
          if (areaSlug(h.area) !== id) continue;
          const key = id + "|" + h.beds;
          const n = seen.get(key) ?? 0;
          if (n < perBucket) {
            seen.set(key, n + 1);
            chosen.push(h);
          }
        }
    }
    return {
      ...snapshot,
      status: !covered
        ? STATUS.unavailable
        : matches.length
          ? STATUS.found
          : STATUS.none,
      asOf: snapshot.period,
      source: listingSource(snapshot),
      homes: chosen.slice(offset, offset + limit),
      total: chosen.length,
      // Added field: how many listings match before any `sample` thinning.
      totalMatching: matches.length,
      // Added field: the display rules and how many listings each one holds back (null if absent).
      quality: data.listingQuality
        ? {
            applied: qualityParam !== "all",
            rules: data.listingQuality.rules,
            counts: data.listingQuality.counts,
          }
        : null,
      offset,
      nextOffset: offset + limit < chosen.length ? offset + limit : null,
    };
  }
  if (path === "/api/health")
    return {
      status: "ok",
      snapshot: data.capturedAt,
      schemaVersion: data.schemaVersion,
      listingPeriod: data.listings?.period ?? null,
      listingExamples: data.listings?.homes.length ?? 0,
      datasets: ["destinations", "safmr", "zipAreas", "buildings", "acs"].filter(
        (k) => data[k],
      ),
      // Added field: the route families this build serves, read by src/data/api.ts.
      routes: ROUTES,
    };
  if (path === "/api/map")
    return {
      capturedAt: data.capturedAt,
      sources: data.sources,
      neighborhoods: data.neighborhoods,
      properties: props,
      amenities,
      coverage: data.coverage,
    };
  if (path === "/api/neighborhoods")
    return {
      capturedAt: data.capturedAt,
      items: data.neighborhoods.features.map((n) => ({
        ...n.properties,
        bbox: n.bbox,
        evidenceAvailable: data.coverage.includes(n.properties.id),
      })),
    };
  if (path === "/api/charts") return evidence(data, f);
  if (path === "/api/reports") {
    const q = url.searchParams.get("q");
    if (q !== null && (q.trim().length < 3 || q.length > 100))
      throw new InputError("Address search needs 3–100 characters");
    const limit = numberParam(url, "limit", 25, 50),
      offset = numberParam(url, "offset", 0, 10000);
    if (!Number.isInteger(limit) || !Number.isInteger(offset) || limit < 1)
      throw new InputError("Invalid pagination");
    return reportItems(data, f, { q: q?.trim() ?? null, limit, offset });
  }
  if (path === "/api/buildings") {
    const address = url.searchParams.get("address") || "";
    if (normalizeAddress(address).length < 3 || address.length > 120)
      throw new InputError("Address lookup needs 3–120 characters");
    return buildingMatches(data, address);
  }
  if (path === "/api/geocode") {
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    if (q.length < 3 || q.length > 100)
      throw new InputError("Address search needs 3–100 characters");
    return {
      items: props
        .filter((p) => p.address.toLowerCase().includes(q))
        .slice(0, 20),
      coverage:
        "Search of imported report-derived addresses only; not a general geocoder",
    };
  }
  if (path === "/api/distance") {
    // coordinatePair() returns null for anything but two plain decimals ("," used to read as 0,0).
    const a = coordinatePair(url.searchParams.get("point")),
      b = coordinatePair(url.searchParams.get("destination"));
    if (!validPoint(a) || !validPoint(b))
      throw new InputError("Use longitude,latitude pairs");
    return {
      kilometers: haversineKm(a, b),
      method: "Great-circle straight-line approximation",
      travelMinutes: null,
      route: null,
    };
  }
  /**
   * @summary /api/neighborhoods/:id/evaluation — every Dashboard V2.1 card from one call.
   * Syntax: one regex with a capture group for the id; `?.` on the optional polygon.
   * Logic: resolve the polygon (Brookline and non-pilot ids are allowed), compute its centroid,
   *   then assemble Blocks: rentalMarket, commute, transit, evidence (densified, with
   *   partialLatestMonth and importStats), records (first page of /api/reports), context (ACS),
   *   comparisonCandidates (the pilot ids) and the standing unknowns.
   * Connection: NeighborhoodBackend/Dashboard reads this instead of five separate calls. Date and
   *   type filters from the URL apply to evidence and records exactly as on /api/charts.
   */
  const evaluation = path.match(/^\/api\/neighborhoods\/([a-z0-9-]+)\/evaluation$/);
  if (evaluation) {
    const id = evaluation[1];
    const n = data.neighborhoods.features.find((n) => n.properties.id === id);
    if (!n && id !== "brookline") return null;
    const centroid = n ? centroidOfGeometry(n.geometry) : null;
    const scoped = { ...f, neighborhood: id };
    const ev = evidence(data, scoped);
    const covered = data.coverage.includes(id);
    const latestMonth = ev.period.latest?.slice(0, 7) ?? null;
    const records = reportItems(data, scoped, { limit: 10, offset: 0 });
    return {
      id,
      name: n?.properties.name ?? "Brookline",
      pilot: covered,
      bbox: n?.bbox ?? null,
      centroid: centroid
        ? { longitude: centroid[0], latitude: centroid[1] }
        : null,
      capturedAt: data.capturedAt,
      rentalMarket: rentalMarket(data, id),
      commute: commute(data, centroid),
      transit: transit(data, id, centroid),
      evidence: block(
        ev.status,
        {
          ...ev,
          monthly: covered
            ? densify(ev.monthly, ev.period.earliest, ev.period.latest)
            : [],
          types: [...ev.types].sort((a, b) => b.value - a.value),
          partialLatestMonth:
            covered && latestMonth === data.capturedAt.slice(0, 7),
          importStats: data.importStats,
          propertiesCount: covered
            ? data.properties.filter((p) => p.neighborhoodId === id).length
            : null,
        },
        {
          asOf: data.capturedAt,
          source: ev.source,
          note: covered
            ? ev.unit
            : "Outside imported RentSmart coverage; unknown is not zero.",
        },
      ),
      records: block(
        records.status,
        { total: records.total, items: records.items, nextOffset: records.nextOffset },
        { asOf: records.asOf, source: records.source, note: records.unit },
      ),
      context: acsContext(data, id),
      comparisonCandidates: data.coverage,
      unknowns,
    };
  }
  const context = path.match(/^\/api\/neighborhoods\/([a-z0-9-]+)\/context$/);
  if (context) {
    const id = context[1];
    if (
      id !== "brookline" &&
      !data.neighborhoods.features.some((n) => n.properties.id === id)
    )
      return null;
    return { id, ...acsContext(data, id) };
  }
  const match = path.match(/^\/api\/neighborhoods\/([a-z0-9-]+)$/);
  if (match) {
    const n = data.neighborhoods.features.find(
      (n) => n.properties.id === match[1],
    );
    if (!n && match[1] !== "brookline") return null;
    const stations = data.amenities.filter((p) => p.neighborhoodId === match[1]);
    return {
      ...(n?.properties ?? { id: "brookline", name: "Brookline" }),
      bbox: n?.bbox ?? null,
      evidence: evidence(data, { ...f, neighborhood: match[1] }),
      properties: data.properties.filter((p) => p.neighborhoodId === match[1]),
      amenities: stations,
      housing: {
        status: STATUS.unavailable,
        asOf: null,
        source: null,
        availableListings: null,
        currentRent: null,
        coverage: "No approved live housing feed connected",
      },
      // Transit sub-block (added): the MBTA join covers every Boston polygon, so an empty list
      // inside a real polygon is no_records_found; Brookline has no polygon, so unavailable.
      transit: {
        status: !n
          ? STATUS.unavailable
          : stations.length
            ? STATUS.found
            : STATUS.none,
        asOf: data.capturedAt,
        source: namedSource(data, "mbta"),
        count: n ? stations.length : null,
      },
      sources: data.sources,
      unknowns,
    };
  }
  if (path === "/api/compare") {
    const ids = (url.searchParams.get("areas") || "").split(",");
    if (
      ids.length < 2 ||
      ids.length > 4 ||
      new Set(ids).size !== ids.length ||
      ids.some(
        (id) =>
          id !== "brookline" &&
          !data.neighborhoods.features.some((n) => n.properties.id === id),
      )
    )
      throw new InputError("Choose 2–4 different neighborhood IDs");
    return {
      items: ids.map((id) => ({
        id,
        ...evidence(data, { ...f, neighborhood: id }),
      })),
      warning:
        "Different coverage and exposure: raw counts do not rank neighborhood quality.",
    };
  }
  if (path === "/api/fit") {
    // Allow-list the one id parameter that was only compared before (review A5).
    const area = url.searchParams.get("area");
    if (area && !knownArea(data, area)) throw new InputError("Unknown neighborhood");
    return {
      items: data.neighborhoods.features.map((n) => ({
        id: n.properties.id,
        name: n.properties.name,
        selected: n.properties.id === area,
        basis:
          "Explicit neighborhood preference only; no inferred safety, rent, quietness or commute score.",
        unknowns,
      })),
    };
  }
  const property = path.match(/^\/api\/properties\/(.+)$/);
  if (property) {
    // decodeId() answers 400 for a malformed percent-escape or an oversized id (review A1).
    const propertyId = decodeId(property[1]);
    const p = data.properties.find((p) => p.id === propertyId);
    return p
      ? {
          ...p,
          sources: data.sources.filter((s) => s.id === p.sourceId),
          unknowns,
        }
      : null;
  }
  return null;
}
