import { createHash } from "node:crypto";

/**
 * @summary Turns Dhruv's evidence files into the rows and SQL that fill the D1 database.
 * Syntax: pure functions (no file or network access); the caller passes parsed JSON in.
 *   `createHash("sha256")` is Node's built-in hashing; `.slice(0, 16)` keeps the first 16 hex
 *   characters, the same length the pre-written summaries use for their own hash.
 * Logic: 1) keep only shown listings (listing-quality.json `hidden` names the held-back ones);
 *   2) attach the matched building's City building-code violations, so the live review and the
 *   pre-written summary read the same facts; 3) copy a few values into plain columns for search;
 *   4) hash everything into one data version; 5) write INSERT statements a re-run can repeat.
 *   Nothing is computed that the source files do not already say: values are copied, and a
 *   missing value stays null.
 * Connection: scripts/load-d1.mjs reads the files and calls buildLoad() then toSql();
 *   backend/d1.test.mjs runs the same SQL in Node's SQLite. Table shapes are in
 *   backend/d1/migrations/0001_listing_facts.sql.
 */

/** Syntax: a frozen list of ids. Logic: the five areas the interface offers; chat and review are
 * about these. Connection: must equal `interfaceAreas` in src/data/pilotAreas.ts (a test compares). */
export const IN_SCOPE_AREAS = Object.freeze(["allston", "brighton", "fenway", "back-bay", "mission-hill"]);

export const hash16 = (value) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex").slice(0, 16);

/**
 * @summary The matched building's City building-code violations, in the listing page's shape.
 * Syntax: violations.byBuilding[parcelId] = [open, closed, firstDate, latestDate];
 *   violations.openItems[parcelId] = up to five [date, code, text].
 * Logic: same lookup as isdFor() on the listing page and isdOf() in the summaries script: a
 *   matched building that is absent from the file has none on record (zeros, no_records_found);
 *   a listing with no matched parcel gets null, never zeros. The note keeps the caveat that an
 *   open case is the City's status for the building, not a repair status for the unit.
 * Connection: listingRow() below; src/data/isdViolations.ts; public/buildings/violations.json.
 */
export function buildingCodeViolations(ev, violations) {
  const id = ev.parcel?.parcelId;
  if (!id || !violations?.byBuilding) return null;
  const row = violations.byBuilding[id];
  return {
    open: row ? row[0] : 0,
    closed: row ? row[1] : 0,
    firstDate: row ? row[2] : null,
    latestDate: row ? row[3] : null,
    openItems: violations.openItems?.[id] ?? [],
    state: row ? "records_found" : "no_records_found",
    window: violations.window ?? null,
    source: "City of Boston Inspectional Services building-code violations",
    note: "For the matched building, not a unit. Open means the City's case is open; the record does not say whether the work was done.",
  };
}

/**
 * @summary One `listings` row: search columns plus the full facts as JSON.
 * Syntax: `?.` reads a field that may be absent; `?? null` stores SQL NULL instead of undefined.
 * Logic: facts = the evidence object as published plus `buildingCodeViolations`. Columns are
 *   copies of values inside facts, so a filter and the JSON can never disagree.
 * Connection: buildLoad(); the AI routes read `facts_json` and hand it to backend/persona.mjs.
 */
export function listingRow(ev, areaId, violations) {
  const facts = { ...ev, buildingCodeViolations: buildingCodeViolations(ev, violations) };
  const facts_json = JSON.stringify(facts);
  return {
    id: ev.listingId,
    area_id: areaId,
    area: ev.neighborhood,
    in_scope: IN_SCOPE_AREAS.includes(areaId) ? 1 : 0,
    rent: ev.rent,
    beds: ev.beds,
    observed_date: ev.observedDate ?? null,
    match: ev.parcel?.match ?? "none",
    address: ev.nearestParcel?.address?.value ?? null,
    parcel_id: ev.parcel?.parcelId ?? null,
    t_stop: ev.nearby?.tStop?.name ?? null,
    t_stop_walk_min: ev.nearby?.tStop?.walkMin ?? null,
    bu_walk_min: ev.commute?.destinations?.["bu-charles-river"]?.walk?.min ?? null,
    fair_rent_delta_pct: ev.fairRent?.deltaPct ?? null,
    open_code_violations: facts.buildingCodeViolations?.open ?? null,
    facts_hash: hash16(facts_json),
    facts_json,
  };
}

/**
 * @summary One `areas` row from public/evidence/neighborhoods.json.
 * Syntax: `context.areas` is an object keyed by area id; `context.safety` and `context.census`
 *   hold the file-wide source, window and caveats.
 * Logic: the area's own numbers travel with the caveats that apply to them, so a tool result
 *   about safety always carries "provisional" and the five caveats Dhruv wrote.
 * Connection: buildLoad(); read by the chat's area tool in a later PR.
 */
export function areaRow(id, area, context, shownListings, quiet = null) {
  const facts = {
    id,
    name: area.name,
    shownListings,
    // Listing-level quiet estimates, counted for this area: NestQ has no area-wide noise measure.
    quietEstimates: quiet,
    listingsPeriod: context.listingsPeriod ?? null,
    medianRentByBeds: area.medianRentByBeds ?? null,
    safety: area.safety ?? null,
    safetyContext: context.safety ?? null,
    census: area.census ?? null,
    censusContext: context.census ?? null,
  };
  return { id, name: area.name, in_scope: IN_SCOPE_AREAS.includes(id) ? 1 : 0, shown_listings: shownListings, facts_json: JSON.stringify(facts) };
}

/**
 * @summary Everything one load writes: listing rows, area rows, valid summaries and metadata.
 * Syntax: `sources` = { areaFiles: [{ neighborhoodId, capturedAt, listings }], quality,
 *   violations, neighborhoods, summaries?, summaryPacket? }. `summaryPacket(ev, isd)` is
 *   buildSummaryPacket() from backend/summaries.mjs when that file exists.
 * Logic: the data version is a hash of every row, so the same files always give the same
 *   version and a re-run changes nothing. A pre-written summary is kept only when its stored
 *   factsHash equals the hash of the packet built from today's facts; a summary whose facts have
 *   changed, or one that cannot be checked because the packet builder is absent, is counted and
 *   left out, which the site treats as "no summary" and falls back.
 * Connection: scripts/load-d1.mjs; backend/d1.test.mjs.
 */
export function buildLoad({ areaFiles, quality, violations, neighborhoods, summaries = null, summaryPacket = null }) {
  const listings = [];
  const evById = new Map();
  for (const file of areaFiles)
    for (const ev of file.listings ?? []) {
      if (quality.hidden?.[ev.listingId]) continue;
      listings.push(listingRow(ev, file.neighborhoodId, violations));
      evById.set(ev.listingId, ev);
    }
  listings.sort((a, b) => a.id.localeCompare(b.id));
  const perArea = new Map();
  for (const l of listings) perArea.set(l.area_id, (perArea.get(l.area_id) ?? 0) + 1);
  /* Syntax: one pass over the shown listings, counting each area's quiet ranks into three bands.
     Logic: the only quiet facts NestQ has are per listing (a 1-10 rank estimated from distance
     to a busy road and nearby noise reports). Counting them per area lets the chat answer "is
     Fenway quiet?" with what exists, without inventing an area-wide measure. The bands are the
     same ones the review uses (7 and up, 5 to 6, 4 and under). Connection: areaRow(); the
     chat's get_area tool in backend/ai-chat.mjs. */
  const quietByArea = new Map();
  for (const l of listings) {
    const score = evById.get(l.id)?.ratings?.quiet?.score;
    if (!Number.isInteger(score)) continue;
    const q = quietByArea.get(l.area_id) ?? { listingsWithEstimate: 0, ranked7to10: 0, ranked5to6: 0, ranked1to4: 0 };
    q.listingsWithEstimate++;
    if (score >= 7) q.ranked7to10++;
    else if (score >= 5) q.ranked5to6++;
    else q.ranked1to4++;
    quietByArea.set(l.area_id, q);
  }
  const quietOf = (id) => (quietByArea.has(id) ? { ...quietByArea.get(id), note: "Counts of listings by their own quiet rank out of 10 (10 is quietest). Each rank is an estimate from distance to a busy road and noise reports filed nearby, for one listing; it is not a sound measurement and not a rating of the area." } : null);
  const areas = Object.entries(neighborhoods.areas ?? {})
    .map(([id, area]) => areaRow(id, area, neighborhoods, perArea.get(id) ?? 0, quietOf(id)))
    .sort((a, b) => a.id.localeCompare(b.id));
  const dataVersion = hash16(JSON.stringify([listings.map((l) => [l.id, l.facts_hash]), areas.map((a) => a.facts_json)]));

  const listingHash = new Map(listings.map((l) => [l.id, l.facts_hash]));
  const summaryRows = [];
  const summaryStats = { inFile: 0, loaded: 0, staleFacts: 0, unknownListing: 0, notChecked: 0 };
  for (const [id, s] of Object.entries(summaries?.summaries ?? {})) {
    summaryStats.inFile++;
    const ev = evById.get(id);
    if (!ev) summaryStats.unknownListing++;
    else if (!summaryPacket) summaryStats.notChecked++;
    else {
      const pid = ev.parcel?.parcelId;
      const row = pid ? violations?.byBuilding?.[pid] : null;
      const isd = row ? { row, items: violations.openItems?.[pid] ?? [] } : null;
      if (typeof s?.text === "string" && summaryPacket(ev, isd).factsHash === s.factsHash) {
        // One fingerprint in the database: a summary that still matches today's facts (its own
        // packet fingerprint was just checked above) is stored under the LISTING's facts_hash,
        // the value the review route looks it up by. Before, the packet fingerprint was stored
        // here and the route compared it with the listing's, so no summary was ever served.
        summaryRows.push({ listing_id: id, text: s.text, facts_hash: listingHash.get(id), model: summaries.model ?? null, generated_at: summaries.generatedAt ?? null });
        summaryStats.loaded++;
      } else summaryStats.staleFacts++;
    }
  }
  const meta = {
    data_version: dataVersion,
    listings: String(listings.length),
    listings_in_scope: String(listings.filter((l) => l.in_scope).length),
    areas: String(areas.length),
    summaries: String(summaryRows.length),
    evidence_captured_at: areaFiles.map((f) => f.capturedAt).filter(Boolean).sort().pop() ?? "",
    quality_captured_at: quality.capturedAt ?? "",
    violations_captured_at: violations?.capturedAt ?? "",
    summaries_generated_at: summaries?.generatedAt ?? "",
  };
  return { dataVersion, listings, areas, summaries: summaryRows, summaryStats, meta };
}

/** Syntax: SQL literal for one value. Logic: null → NULL, numbers as they are, text in single
 * quotes with every quote doubled (the only escape SQLite needs). Connection: toSql(). */
const lit = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");

/**
 * @summary The SQL for one load: replace every row, then delete rows from older versions.
 * Syntax: one `INSERT OR REPLACE` per row (D1 limits a statement to 100 kB; the largest row is
 *   about 9 kB). No BEGIN/COMMIT, which D1 rejects in a file.
 * Logic: safe to run twice. `loaded_at` is the only value that differs between two runs on the
 *   same files, and it is passed in so tests stay deterministic. Old rows are deleted last, so a
 *   run that stops halfway leaves the previous data readable.
 * Connection: scripts/load-d1.mjs writes this to .cf-build/d1-data.sql for `wrangler d1 execute`.
 */
export function toSql(load, loadedAt) {
  const v = load.dataVersion;
  const insert = (table, row) => `INSERT OR REPLACE INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(lit).join(", ")});`;
  const lines = [`-- NestQ D1 load · data version ${v} · generated by scripts/load-d1.mjs · do not edit`];
  for (const l of load.listings) lines.push(insert("listings", { ...l, data_version: v }));
  for (const a of load.areas) lines.push(insert("areas", { ...a, data_version: v }));
  for (const s of load.summaries) lines.push(insert("summaries", { ...s, data_version: v }));
  for (const table of ["listings", "areas"]) lines.push(`DELETE FROM ${table} WHERE data_version <> ${lit(v)};`);
  // Summaries mirror the file exactly: one that is no longer valid (or whose file is gone) is
  // removed even when the facts version is unchanged.
  lines.push(load.summaries.length ? `DELETE FROM summaries WHERE listing_id NOT IN (${load.summaries.map((s) => lit(s.listing_id)).join(", ")});` : "DELETE FROM summaries;");
  for (const [key, value] of Object.entries({ ...load.meta, loaded_at: loadedAt })) lines.push(insert("data_meta", { key, value }));
  return lines.join("\n") + "\n";
}
