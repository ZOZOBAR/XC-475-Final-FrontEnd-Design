/**
 * @summary Lists Boston addresses that are NOT in the residential building index (colleges and
 *   dorms, commercial and industrial buildings), so the address check can say what they are.
 * Syntax: `npm run refresh:other-parcels -- <fy2026-assessment.csv> <rentsmart.csv>`. csv-parse
 *   streams both files; Maps group assessment rows by parcel (GIS_ID).
 * Logic: the building index (public/buildings/<zip>.json) holds residential parcels only, so an
 *   address such as a university residence returned "street not found". This script keeps the
 *   assessment's exempt (E, EA), commercial (C, CC), industrial (I) and agricultural (AH) parcels
 *   that are not already in the index and have a street number. For each distinct address on a
 *   parcel it records the City's land-use descriptions, the owner of record, the year built and
 *   how many RentSmart reports name that parcel. No scores are computed: these buildings have no
 *   residential peer group. Parking lots, vacant land and condo parking are left out.
 * Connection: output public/buildings/other.json, read by src/data/buildingLookup.ts through
 *   findOtherParcels() in backend/address.mjs; shown by src/components/BuildingCheck.tsx.
 */
import { createReadStream, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { parse } from "csv-parse";
import { normalizeStreet } from "../backend/address.mjs";
import { recordManifest } from "./lib/manifest.mjs";

const [assessmentPath, rentsmartPath] = process.argv.slice(2);
if (!assessmentPath || !rentsmartPath)
  throw new Error("Usage: node scripts/build-other-parcels.mjs <assessment.csv> <rentsmart.csv>");
const KEEP = new Set(["E", "EA", "C", "CC", "I", "AH"]);
const rows = (path) => createReadStream(path).pipe(parse({ columns: true, bom: true, skip_empty_lines: true }));
const clean = (v) => (v == null ? null : String(v).trim() || null);
const title = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/(\d)([a-z])\b/g, (_, d, c) => d + c.toUpperCase());
// Land-use text keeps a few all-capitals abbreviations readable ("Bank ATM", not "Bank Atm").
const useText = (s) => title(s).replace(/\bAtm\b/g, "ATM").replace(/\s+/g, " ");

const indexed = new Set();
for (const file of readdirSync("public/buildings"))
  if (/^\d{5}\.json$/.test(file))
    for (const row of JSON.parse(readFileSync("public/buildings/" + file, "utf8")).rows) indexed.add(row[0]);

const parcels = new Map();
const pidToGis = new Map();
for await (const r of rows(assessmentPath)) {
  const gis = clean(r.GIS_ID);
  if (!gis || indexed.has(gis) || !KEEP.has(clean(r.LU)) || !clean(r.ST_NAME) || !clean(r.ST_NUM)) continue;
  pidToGis.set(clean(r.PID), gis);
  const p = parcels.get(gis) ?? { gis, addresses: new Map(), uses: new Set(), owner: null, yearBuilt: null, value: -1 };
  const n1 = clean(r.ST_NUM),
    n2 = clean(r.ST_NUM2);
  const stNum = n2 && n2 !== n1 ? `${n1}-${n2}` : n1;
  p.addresses.set(stNum + "|" + r.ST_NAME, { stNum: n1, stNum2: n2, name: clean(r.ST_NAME), zip: clean(r.ZIP_CODE)?.slice(0, 5) ?? null, address: title(stNum + " " + clean(r.ST_NAME)) });
  if (clean(r.LU_DESC)) p.uses.add(useText(clean(r.LU_DESC)));
  // The row with the highest assessed value names the owner and year built for the parcel.
  const value = Number(String(r.TOTAL_VALUE ?? "").replace(/[^\d.]/g, "")) || 0;
  if (value > p.value) {
    p.value = value;
    p.owner = clean(r.OWNER);
    p.yearBuilt = Number(clean(r.YR_BUILT)) || null;
  }
  parcels.set(gis, p);
}
const reports = new Map();
for await (const r of rows(rentsmartPath)) {
  const gis = pidToGis.get(clean(r.parcel)) ?? (parcels.has(clean(r.parcel)) ? clean(r.parcel) : null);
  if (!gis) continue;
  const c = reports.get(gis) ?? { total: 0, latest: null };
  c.total++;
  const date = clean(r.date)?.slice(0, 10) ?? null;
  if (date && (!c.latest || date > c.latest)) c.latest = date;
  reports.set(gis, c);
}
const out = [];
for (const p of [...parcels.values()].sort((a, b) => a.gis.localeCompare(b.gis)))
  for (const a of p.addresses.values())
    out.push([p.gis, a.address, a.stNum, a.stNum2, normalizeStreet(a.name), a.zip, [...p.uses].slice(0, 3).join("; "), p.owner, p.yearBuilt, reports.get(p.gis)?.total ?? 0, reports.get(p.gis)?.latest ?? null]);
const builtAt = new Date().toISOString();
const text =
  JSON.stringify({
    schemaVersion: 1,
    builtAt,
    builtBy: "scripts/build-other-parcels.mjs",
    source: "City of Boston Property Assessment FY2026; RentSmart report counts by parcel",
    landUseKept: [...KEEP],
    note: "Addresses outside the residential building index: exempt (colleges, dorms, hospitals, churches, government), commercial and industrial parcels. Facts only; no scores.",
    counts: { parcels: parcels.size, addresses: out.length, withReports: [...reports.keys()].length },
    columns: ["id", "address", "stNum", "stNum2", "street", "zip", "landUse", "owner", "yearBuilt", "rsTotal", "rsLatest"],
    rows: out,
  }) + "\n";
writeFileSync("public/buildings/other.json", text);
await recordManifest("other-parcels", {
  label: "Non-residential Boston addresses for the address check (derived)",
  sourceUrl: "https://data.boston.gov/dataset/property-assessment",
  license: "Derived from City of Boston open data (PDDL)",
  retrievedAt: builtAt,
  observedAt: "FY2026 assessment",
  file: "public/buildings/other.json",
  sha256: createHash("sha256").update(text).digest("hex"),
  bytes: Buffer.byteLength(text),
  rows: out.length,
});
console.log(JSON.stringify({ parcels: parcels.size, addresses: out.length, withReports: reports.size, bytes: Buffer.byteLength(text) }));
