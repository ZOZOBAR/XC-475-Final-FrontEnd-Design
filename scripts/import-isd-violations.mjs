/**
 * @summary Joins the City's Building and Property Violations to NestQ's building ids, with status.
 * Syntax: `parse` from csv-parse reads each CSV as a stream of row objects (the SAM file is
 *   about 120 MB, so it is not loaded whole); Maps group rows by building id.
 *   Run: `npm run refresh:isd-violations -- <violations.csv> <sam_addresses.csv>`.
 * Logic: each violation row carries `sam_id`, the City's address id. The Live SAM Addresses file
 *   maps that id to `map_par_id`, the parcel id that public/buildings/ uses as the building id.
 *   So the join is violations.sam_id -> SAM.sam_address_id -> SAM.map_par_id -> building id,
 *   with no name or address matching. Exact duplicate rows are counted once. For every indexed
 *   residential building the file keeps counts of open and closed violations and the first and
 *   latest dates; for buildings with open ones it also keeps up to five (date, code, short text).
 *   Rows with no sam_id, an unknown sam_id or a non-residential parcel are counted and left out.
 *   This is the one City source here that says whether a violation is open or closed (RentSmart
 *   does not). A violation is a record about the building, not about a unit or a person.
 * Connection: inputs are the two Analyze Boston downloads (see backend/data/manifest.json) and
 *   public/buildings/<zip>.json from scripts/build-building-index.mjs. Output
 *   public/buildings/violations.json, fetched by src/data/isdViolations.ts for the listing page.
 */
import { createReadStream, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { parse } from "csv-parse";
const [violationsPath, samPath] = process.argv.slice(2);
if (!violationsPath || !samPath)
  throw new Error("Usage: node scripts/import-isd-violations.mjs <violations.csv> <sam_addresses.csv>");
const rows = (path) => createReadStream(path).pipe(parse({ columns: true, bom: true, skip_empty_lines: true }));

const indexed = new Set();
for (const file of readdirSync("public/buildings")) {
  if (!/^\d{5}\.json$/.test(file)) continue;
  for (const row of JSON.parse(readFileSync("public/buildings/" + file, "utf8")).rows) indexed.add(row[0]);
}
const samToParcel = new Map();
for await (const r of rows(samPath)) if (r.map_par_id) samToParcel.set(r.sam_address_id, r.map_par_id);

const seen = new Set();
const byBuilding = new Map();
const counts = { rows: 0, duplicateRows: 0, noSamId: 0, samIdNotFound: 0, notResidential: 0, joined: 0, open: 0, closed: 0 };
let from = null,
  to = null;
for await (const r of rows(violationsPath)) {
  counts.rows++;
  const key = [r.case_no, r.status_dttm, r.status, r.code, r.sam_id, r.description].join("|");
  if (seen.has(key)) {
    counts.duplicateRows++;
    continue;
  }
  seen.add(key);
  if (!r.sam_id) {
    counts.noSamId++;
    continue;
  }
  const parcel = samToParcel.get(r.sam_id);
  if (!parcel) {
    counts.samIdNotFound++;
    continue;
  }
  if (!indexed.has(parcel)) {
    counts.notResidential++;
    continue;
  }
  const open = r.status === "Open";
  if (!open && r.status !== "Closed") throw new Error("Unexpected status " + r.status);
  const date = /^\d{4}-\d{2}-\d{2}/.test(r.status_dttm) ? r.status_dttm.slice(0, 10) : null;
  const b = byBuilding.get(parcel) ?? { open: 0, closed: 0, first: null, latest: null, items: [] };
  if (open) {
    b.open++;
    counts.open++;
    b.items.push([date, r.code.trim(), r.description.trim().replace(/\s+/g, " ").slice(0, 140)]);
  } else {
    b.closed++;
    counts.closed++;
  }
  if (date) {
    if (!b.first || date < b.first) b.first = date;
    if (!b.latest || date > b.latest) b.latest = date;
    if (!from || date < from) from = date;
    if (!to || date > to) to = date;
  }
  byBuilding.set(parcel, b);
  counts.joined++;
}
const ids = [...byBuilding.keys()].sort();
const out = {
  schemaVersion: 1,
  capturedAt: new Date().toISOString(),
  builtBy: "scripts/import-isd-violations.mjs",
  source: "City of Boston Inspectional Services, Building and Property Violations (Analyze Boston)",
  sourceUrl: "https://data.boston.gov/dataset/building-and-property-violations1",
  joinVia: "https://data.boston.gov/dataset/live-street-address-management-sam-addresses",
  license: "Open Data Commons Public Domain Dedication and License (PDDL)",
  inputSha256: createHash("sha256").update(readFileSync(violationsPath)).digest("hex"),
  window: { from, to },
  method: "violations.sam_id -> SAM.sam_address_id -> SAM.map_par_id -> building id. No address or name matching.",
  note: "Mostly building-code cases (780 CMR), not the housing and sanitary records in RentSmart. Building level, not unit level. Open means the City's record is open; it is not proof of a current hazard.",
  counts: { ...counts, buildings: ids.length, buildingsWithOpen: ids.filter((id) => byBuilding.get(id).open).length },
  columns: ["open", "closed", "firstDate", "latestDate"],
  byBuilding: Object.fromEntries(ids.map((id) => [id, [byBuilding.get(id).open, byBuilding.get(id).closed, byBuilding.get(id).first, byBuilding.get(id).latest]])),
  openItems: Object.fromEntries(
    ids
      .filter((id) => byBuilding.get(id).open)
      .map((id) => [id, byBuilding.get(id).items.sort((a, b) => String(b[0]).localeCompare(String(a[0]))).slice(0, 5)]),
  ),
};
writeFileSync("public/buildings/violations.json", JSON.stringify(out) + "\n");
console.log(JSON.stringify(out.counts), JSON.stringify(out.window));
