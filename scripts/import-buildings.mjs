import { mkdir, writeFile, rename } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { recordManifest } from "./lib/manifest.mjs";
import { normalizeAddress } from "../backend/api.mjs";
import { get } from "./refresh-neighborhoods.mjs";
/**
 * @summary City of Boston "Short-Term Rental Eligibility" rows for pilot-area addresses →
 *   backend/data/buildings.json.
 * Syntax: `fields` limits the CKAN columns returned; `sort=_id asc` + `offset` paging with a
 *   constant `total` check mirrors refresh-neighborhoods.mjs. Map lookups are O(1) per row.
 * Logic: the source has 399k rows for every Boston address and no ZIP, coordinates or
 *   neighborhood column, so it cannot be filtered spatially. Instead a row is kept when its
 *   normalized SAM address equals, or extends with a unit suffix, a report-derived pilot address
 *   already in the snapshot. That bounds the file to the four pilot areas. Kept fields are the
 *   City's own flags; the "land use" field in the brief does not exist in this resource.
 * Connection: backend/api.mjs → buildingMatches() serves /api/buildings?address= and the
 *   `building` block on /api/listings/:id (MAPC rows have no street address, so there it stays
 *   not_verified). npm run refresh:buildings.
 */
const resourceId = "83621b97-9a00-4aa7-bf43-28cae04969d4";
const datasetUrl = "https://data.boston.gov/dataset/short-term-rental-eligibility";
const api = "https://data.boston.gov/api/3/action/";
const keep = [
  "_id",
  "sam_address_id",
  "sam_address",
  "problem property",
  "problem property owner",
  "open violation count",
  "violations in the last 6 months",
  "unit owner-occupied",
  "building owner-occupied",
  "units in building",
  "building single owner",
  "income restricted",
  "legally restricted",
  "issued_registration",
  "home-share eligible",
  "limited-share eligible",
  "owner-adjacent eligible",
];
const retrievedAt = new Date().toISOString();
const meta = await get(api + "package_show?id=short-term-rental-eligibility");
const resource = meta.resources.find((r) => r.id === resourceId);
if (!resource) throw new Error("STR resource id changed");
const geo = JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8"));
/**
 * @summary Index of pilot street addresses ("59 hopedale st") → property id.
 * Syntax: `split(",")[0]` drops the ZIP RentSmart appends after a comma.
 * Logic: one key per report-derived address in a pilot polygon; units are not part of the key.
 * Connection: `properties` in neighborhoods.json already carry the planning-neighborhood join.
 */
const streets = new Map();
for (const p of geo.properties) {
  const key = normalizeAddress(p.address.split(",")[0]);
  if (key) streets.set(key, p.id);
}
const rows = [];
let total = Infinity,
  offset = 0,
  raw = 0;
while (offset < total) {
  const page = await get(
    api +
      "datastore_search?" +
      new URLSearchParams({
        resource_id: resourceId,
        fields: keep.join(","),
        sort: "_id asc",
        limit: "32000",
        offset: String(offset),
      }),
  );
  if (!Number.isInteger(page.total) || (Number.isFinite(total) && page.total !== total))
    throw new Error("Source changed during import; retry");
  total = page.total;
  if (!page.records.length && offset < total) throw new Error("Incomplete records");
  for (const r of page.records) {
    raw++;
    const normalized = normalizeAddress(r.sam_address);
    // Try the full address, then drop trailing unit tokens (max three) until a pilot street matches.
    const tokens = normalized.split(" ");
    let propertyId = null,
      key = null;
    for (let cut = 0; cut <= 3 && tokens.length - cut >= 2; cut++) {
      const candidate = tokens.slice(0, tokens.length - cut).join(" ");
      if (streets.has(candidate)) {
        propertyId = streets.get(candidate);
        key = candidate;
        break;
      }
    }
    if (!propertyId) continue;
    const num = (v) => (v === null || v === undefined || String(v).trim() === "" ? null : Number(v));
    rows.push({
      sourceRowId: r._id,
      samAddressId: r.sam_address_id,
      address: r.sam_address,
      normalized,
      streetKey: key,
      propertyId,
      problemProperty: r["problem property"],
      problemPropertyOwner: r["problem property owner"],
      openViolationCount: num(r["open violation count"]),
      violationsLast6Months: num(r["violations in the last 6 months"]),
      unitOwnerOccupied: r["unit owner-occupied"],
      buildingOwnerOccupied: r["building owner-occupied"],
      unitsInBuilding: num(r["units in building"]),
      buildingSingleOwner: r["building single owner"],
      incomeRestricted: r["income restricted"],
      legallyRestricted: r["legally restricted"],
      issuedRegistration: r.issued_registration,
      homeShareEligible: r["home-share eligible"],
      limitedShareEligible: r["limited-share eligible"],
      ownerAdjacentEligible: r["owner-adjacent eligible"],
    });
  }
  offset += page.records.length;
}
if (rows.length < 100) throw new Error("Unexpectedly few pilot building rows: " + rows.length);
/**
 * @summary Column/tuple encoding keeps the file (and the Worker bundle) small.
 * Syntax: `columns` lists field names once; each row is an array in that order. `normalized` and
 *   `streetKey` are not stored because backend/api.mjs recomputes them with normalizeAddress().
 * Logic: 27k object rows gzip to ~1.4 MB (base64) and would push the Worker over its 3 MB limit;
 *   the same rows as tuples are ~0.6 MB. The API decodes them once per snapshot.
 * Connection: backend/api.mjs → buildingRows() reverses this encoding.
 */
const columns = [
  "samAddressId",
  "address",
  "propertyId",
  "problemProperty",
  "problemPropertyOwner",
  "openViolationCount",
  "violationsLast6Months",
  "unitOwnerOccupied",
  "buildingOwnerOccupied",
  "unitsInBuilding",
  "buildingSingleOwner",
  "incomeRestricted",
  "legallyRestricted",
  "issuedRegistration",
  "homeShareEligible",
  "limitedShareEligible",
  "ownerAdjacentEligible",
];
const license = meta.license_title || "License not specified";
const snapshot = {
  schemaVersion: 1,
  source: "City of Boston, Short-Term Rental Eligibility",
  sourceUrl: datasetUrl,
  resourceId,
  license,
  attribution: "Source: City of Boston, " + (meta.license_title ? license : "license not specified"),
  retrievedAt,
  observedAt: resource.last_modified ?? meta.metadata_modified,
  rawRows: raw,
  keptRows: rows.length,
  matchedProperties: new Set(rows.map((r) => r.propertyId)).size,
  pilotStreets: streets.size,
  sourceFields: keep,
  caveats: [
    "Rows are kept only when the City address matches a report-derived pilot address; this is not every pilot-area building.",
    "A problem-property or violation flag is the City's designation as published; it is not a repair status and an owner-of-record is not responsibility.",
    "No ZIP, coordinates or land-use field exists in this resource; the planning area comes from the matched RentSmart property.",
  ],
  columns,
  rows: rows.map((r) => columns.map((c) => r[c] ?? null)),
};
await mkdir("backend/data", { recursive: true });
await writeFile("backend/data/buildings.json.tmp", JSON.stringify(snapshot) + "\n");
await rename("backend/data/buildings.json.tmp", "backend/data/buildings.json");
console.log(
  JSON.stringify(
    await recordManifest("buildings", {
      label: snapshot.source,
      sourceUrl: datasetUrl,
      resourceId,
      license,
      retrievedAt,
      observedAt: snapshot.observedAt,
      rawRows: raw,
      keptRows: rows.length,
      file: "backend/data/buildings.json",
    }),
  ),
);
