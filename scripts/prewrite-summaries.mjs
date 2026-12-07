/**
 * @summary Prepares fact packets, checks and saves the pre-written generic listing summaries.
 * Syntax: `node scripts/prewrite-summaries.mjs <command> [arg]`, commands:
 *   status            how many are saved, which batch is next, any stale summaries
 *   packets <N|pilot> write tmp/prewrite/batch-NN.packets.json (only listings not yet saved)
 *   check <file>      check a drafts file ({ "<listingId>": "<summary>" }) without saving
 *   merge <file>      check, then save every passing summary; failing ones are listed (exit 1)
 *   verify            re-check every saved summary against today's evidence (exit 1 on any problem)
 *   manifest          record the `listing-summaries` row in backend/data/manifest.json (run last)
 *   flags             write two review lists for Dhruv in docs/review/: non-housing-matches.csv (shown
 *                     listings matched to a parcel whose tax type is not a home) and
 *                     shared-building-matches.csv (parcels that 4 or more shown listings were matched
 *                     to, such as 31 ads on one two-family house; the match may be wrong)
 * Logic: the 1,220 shown listings (src/data/listing-quality.json) are put in a fixed order: the
 *   five interface areas first (src/data/pilotAreas.ts order), then the other areas A to Z, by id
 *   within an area. Batches are fixed 40-listing slices of that order: 1-16 cover the five areas
 *   (640), 17-31 the rest (580). Summaries are written by a person or model reading the packets;
 *   this script never writes prose. Saving happens after every batch, with a write-then-rename so a
 *   cut-off session leaves the last good file.
 * Connection: rules and packet shape live in backend/summaries.mjs; output is
 *   public/ai/listing-summaries.json (served as a static file, not bundled into the Worker; the AI
 *   review session reads this path), shaped { dataVersion, model, generatedAt, summaries };
 *   backend/summaries.test.mjs runs `verify`'s checks inside `npm run verify`.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, renameSync, existsSync } from "node:fs";
import { buildSummaryPacket, checkSummary, numbersIn, HOUSING_TYPES } from "../backend/summaries.mjs";
import { recordManifest } from "./lib/manifest.mjs";

export const OUT = "public/ai/listing-summaries.json";
export const MODEL = "claude-opus-5-5";
const VIOLATIONS = "public/buildings/violations.json";
const WORK = "tmp/prewrite";
const BATCH = 40;
const FIVE = ["allston", "brighton", "fenway", "back-bay", "mission-hill"];

/**
 * @summary Loads every shown listing's evidence record in the fixed batch order.
 * Syntax: readdirSync lists public/evidence; listing-quality.json's `hidden` map names the
 *   held-back ids, so "shown" is every id not in it.
 * Logic: same filter as scripts/mark-listing-quality.mjs and src/data/demo.ts, so the set here is
 *   exactly what Explore shows.
 * Connection: used by every command; also imported by backend/summaries.test.mjs.
 */
export function loadShown() {
  const quality = JSON.parse(readFileSync("src/data/listing-quality.json", "utf8"));
  const byArea = new Map();
  for (const file of readdirSync("public/evidence")) {
    if (file === "index.json" || file === "neighborhoods.json") continue;
    const doc = JSON.parse(readFileSync("public/evidence/" + file, "utf8"));
    byArea.set(doc.neighborhoodId, { name: doc.neighborhood, capturedAt: doc.capturedAt, listings: (doc.listings ?? []).filter((e) => !quality.hidden[e.listingId]).sort((a, b) => a.listingId.localeCompare(b.listingId)) });
  }
  const others = [...byArea.keys()].filter((id) => !FIVE.includes(id)).sort((a, b) => byArea.get(a).name.localeCompare(byArea.get(b).name));
  const ordered = [...FIVE, ...others].flatMap((id) => byArea.get(id)?.listings ?? []);
  const violations = JSON.parse(readFileSync(VIOLATIONS, "utf8"));
  // dataVersion names the three inputs a summary depends on, by their own capture timestamps.
  const dataVersion = `evidence ${byArea.get("allston")?.capturedAt} · shown ${quality.capturedAt} · violations ${violations.capturedAt}`;
  return { quality, ordered, violations, dataVersion };
}

/**
 * @summary The building-code row for a listing's matched parcel, in the shape buildSummaryPacket() takes.
 * Syntax: byBuilding[id] = [open, closed, firstDate, latestDate]; openItems[id] = [[date, code, text]].
 * Connection: same lookup as src/data/isdViolations.ts isdFor(parcelId) on the listing page.
 */
export function isdOf(violations, ev) {
  const id = ev.parcel?.parcelId;
  const row = id ? violations.byBuilding[id] : null;
  return row ? { row, items: violations.openItems[id] ?? [] } : null;
}

/**
 * @summary Reads the saved summaries file, or an empty one when none exists yet.
 * Syntax: existsSync guards the first run.
 * Logic: the shape is the one the AI review session expects (Ved, 2026-12-06):
 *   { dataVersion, model, generatedAt, summaries: { [listingId]: { text, factsHash } } }.
 *   Who wrote the text, how and under which rules is in docs/listing-summaries.md and the
 *   `listing-summaries` row of backend/data/manifest.json.
 * Connection: merge (writes), status and verify (read), backend/summaries.test.mjs (reads).
 */
export function loadSaved() {
  if (existsSync(OUT)) return JSON.parse(readFileSync(OUT, "utf8"));
  return { dataVersion: null, model: MODEL, generatedAt: null, summaries: {} };
}

/**
 * @summary Writes the summaries file atomically with ids sorted, so diffs stay small.
 * Syntax: write to `<file>.tmp`, then renameSync over the real file (atomic on one disk).
 * Connection: merge only.
 */
function save(doc) {
  const summaries = Object.fromEntries(Object.entries(doc.summaries).sort(([a], [b]) => a.localeCompare(b)));
  const out = { dataVersion: doc.dataVersion, model: MODEL, generatedAt: new Date().toISOString(), summaries };
  mkdirSync("public/ai", { recursive: true });
  writeFileSync(OUT + ".tmp", JSON.stringify(out, null, 2) + "\n");
  renameSync(OUT + ".tmp", OUT);
}

/**
 * @summary Builds a packet and confirms every number in it also appears in the full record.
 * Syntax: numbersIn() tokenizes both sides the same way; a Set gives fast lookup.
 * Logic: belt and braces for the "every number is in the record" rule: the checker compares a
 *   summary with the packet, and this proves the packet is a subset of the record (the evidence
 *   record plus the building's row in public/buildings/violations.json).
 * Connection: packets, merge, verify.
 */
export function packetFor(ev, isd = null) {
  const built = buildSummaryPacket(ev, isd);
  const record = new Set(numbersIn(JSON.stringify(ev) + JSON.stringify(isd)));
  const { id: _id, ...rest } = built.packet;
  void _id;
  for (const n of numbersIn(JSON.stringify(rest))) if (!record.has(n)) throw new Error(`packet number ${n} not in record ${ev.listingId}`);
  return built;
}

const ownerOf = (ev) => ev.nearestParcel?.ownerOfRecord?.value ?? null;
const batchOf = (index) => Math.floor(index / BATCH) + 1;

/**
 * @summary Picks 20 varied listings (4 per interface area) for the first reviewed sample.
 * Syntax: Array.find over each area's listings with a list of tests; a Set avoids picking twice.
 * Logic: per area one flagged building, one with no City reports, one condo or non-residential
 *   record, and one more, so the sample shows the hard cases before the full run.
 * Connection: `packets pilot`, run once on 2026-12-06.
 */
function pilotIds(ordered) {
  const picked = [];
  for (const area of FIVE) {
    const list = ordered.filter((e) => e.neighborhoodId === area);
    const tests = [(e) => (e.flags ?? []).length, (e) => e.records?.rentsmart?.total === 0, (e) => !/family|Apartment|Residential \+/.test(e.nearestParcel?.buildingType?.value ?? ""), () => true];
    const chosen = new Set();
    for (const test of tests) {
      const hit = list.find((e) => !chosen.has(e.listingId) && test(e));
      if (hit) chosen.add(hit.listingId);
    }
    picked.push(...chosen);
  }
  return picked;
}

function checkFile(file, { write }) {
  const { ordered, violations, dataVersion } = loadShown();
  const byId = new Map(ordered.map((e, i) => [e.listingId, { ev: e, index: i }]));
  const drafts = JSON.parse(readFileSync(file, "utf8"));
  const saved = loadSaved();
  let ok = 0;
  const failed = [];
  for (const [id, text] of Object.entries(drafts)) {
    const hit = byId.get(id);
    if (!hit) {
      failed.push({ id, problems: [{ rule: "unknown-id", detail: "not a shown listing" }] });
      continue;
    }
    const { packet, factsHash } = packetFor(hit.ev, isdOf(violations, hit.ev));
    const problems = checkSummary(text, packet, { ownerName: ownerOf(hit.ev) });
    if (problems.length) failed.push({ id, problems });
    else {
      ok++;
      if (write) saved.summaries[id] = { text: text.trim(), factsHash };
    }
  }
  if (write && ok) {
    saved.dataVersion = dataVersion;
    save(saved);
  }
  for (const f of failed) console.log(`FAIL ${f.id}\n  ${f.problems.map((p) => `[${p.rule}] ${p.detail}`).join("\n  ")}`);
  console.log(`${write ? "saved" : "passed"} ${ok}, failed ${failed.length}${write ? `; total saved ${Object.keys(saved.summaries).length}` : ""}`);
  return failed.length;
}

/**
 * @summary Re-checks every saved summary: still a shown listing, same facts hash, all rules pass.
 * Syntax: returns an array of problem strings; empty means the file is good.
 * Logic: a changed hash means the evidence was refreshed after the summary was written, so the
 *   summary must be rewritten rather than trusted.
 * Connection: `verify` command and backend/summaries.test.mjs.
 */
export function verifySaved() {
  const { ordered, violations, dataVersion } = loadShown();
  const byId = new Map(ordered.map((e) => [e.listingId, e]));
  const saved = loadSaved();
  const issues = [];
  if (Object.keys(saved.summaries).length && saved.dataVersion !== dataVersion) issues.push(`dataVersion "${saved.dataVersion}" is not today's "${dataVersion}"`);
  if (saved.model !== MODEL) issues.push(`model "${saved.model}" is not ${MODEL}`);
  for (const [id, row] of Object.entries(saved.summaries)) {
    const ev = byId.get(id);
    if (!ev) {
      issues.push(`${id}: no longer a shown listing`);
      continue;
    }
    const { packet, factsHash } = packetFor(ev, isdOf(violations, ev));
    if (factsHash !== row.factsHash) issues.push(`${id}: evidence changed since it was written (hash ${row.factsHash} → ${factsHash})`);
    for (const p of checkSummary(row.text, packet, { ownerName: ownerOf(ev) })) issues.push(`${id}: [${p.rule}] ${p.detail}`);
  }
  return { issues, saved: Object.keys(saved.summaries).length, shown: ordered.length };
}

async function main() {
  const [command, arg] = process.argv.slice(2);
  if (command === "status") {
    const { ordered } = loadShown();
    const saved = loadSaved().summaries;
    const left = ordered.map((e, i) => ({ id: e.listingId, batch: batchOf(i), five: FIVE.includes(e.neighborhoodId) })).filter((r) => !saved[r.id]);
    const five = ordered.filter((e) => FIVE.includes(e.neighborhoodId)).length;
    console.log(`shown ${ordered.length} (five areas ${five}, rest ${ordered.length - five})`);
    console.log(`saved ${Object.keys(saved).length}; left in five areas ${left.filter((r) => r.five).length}, left elsewhere ${left.filter((r) => !r.five).length}`);
    console.log(left.length ? `next batch: ${left[0].batch} of ${batchOf(ordered.length - 1)}` : "all batches saved");
    const { issues } = verifySaved();
    console.log(issues.length ? `${issues.length} problem(s) in saved file; run verify` : "saved file passes verify");
  } else if (command === "packets") {
    const { ordered, violations } = loadShown();
    const saved = loadSaved().summaries;
    const ids = arg === "pilot" ? new Set(pilotIds(ordered)) : null;
    const n = Number(arg);
    if (!ids && !(n >= 1)) throw new Error("usage: packets <batch number|pilot>");
    const rows = ordered.filter((e, i) => (ids ? ids.has(e.listingId) : batchOf(i) === n) && !saved[e.listingId]).map((e) => packetFor(e, isdOf(violations, e)).packet);
    mkdirSync(WORK, { recursive: true });
    const file = `${WORK}/batch-${ids ? "pilot" : String(n).padStart(2, "0")}.packets.json`;
    writeFileSync(file, JSON.stringify(rows, null, 1) + "\n");
    console.log(`${rows.length} packets → ${file}`);
  } else if (command === "check" || command === "merge") {
    if (!arg) throw new Error(`usage: ${command} <drafts.json>`);
    process.exitCode = checkFile(arg, { write: command === "merge" }) ? 1 : 0;
  } else if (command === "verify") {
    const { issues, saved, shown } = verifySaved();
    for (const i of issues) console.log(i);
    console.log(`${saved} of ${shown} saved; ${issues.length} problem(s)`);
    process.exitCode = issues.length ? 1 : 0;
  } else if (command === "manifest") {
    // Provenance row required by CLAUDE.md: what the file is, how it was written, from which inputs.
    const saved = loadSaved();
    const row = await recordManifest("listing-summaries", {
      label: "NestQ pre-written listing summaries (generic, no persona)",
      sourceUrl: "https://github.com/VedantKejariwal/xc475Codebase/blob/demo-day/scripts/prewrite-summaries.mjs",
      license: "Text written for NestQ by Claude (claude-opus-5-5) from derived facts; each input keeps its own license (MAPC, City of Boston PDDL, HUD, OpenStreetMap ODbL, MassDOT).",
      retrievedAt: saved.generatedAt,
      observedAt: "2026-09",
      model: saved.model,
      dataVersion: saved.dataVersion,
      count: Object.keys(saved.summaries).length,
      method: "One fact packet per shown listing (backend/summaries.mjs buildSummaryPacket), summary written in a Claude Code session with no API calls, saved only after checkSummary() passed. See docs/listing-summaries.md.",
      inputs: ["public/evidence/*.json", "src/data/listing-quality.json", "public/buildings/violations.json"],
      file: OUT,
    });
    console.log(row);
  } else if (command === "flags") {
    const { ordered } = loadShown();
    const rows = ordered.filter((e) => !HOUSING_TYPES.includes(e.nearestParcel?.buildingType?.value));
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = ["listingId,neighborhood,beds,rent,matchedAddress,parcelId,taxType,landUse,match,matchBasis,distanceM"];
    for (const e of rows) lines.push([e.listingId, e.neighborhood, e.beds, e.rent, e.nearestParcel?.address?.value, e.parcel?.parcelId, e.nearestParcel?.buildingType?.value, e.nearestParcel?.landUse?.value, e.parcel?.match, e.parcel?.basis, e.parcel?.distanceM].map(q).join(","));
    mkdirSync("docs/review", { recursive: true });
    writeFileSync("docs/review/non-housing-matches.csv", lines.join("\n") + "\n");
    console.log(`${rows.length} shown listings matched to a non-housing tax type → docs/review/non-housing-matches.csv`);
    const byParcel = new Map();
    for (const e of ordered) byParcel.set(e.parcel?.parcelId, [...(byParcel.get(e.parcel?.parcelId) ?? []), e]);
    const shared = [...byParcel.values()].filter((list) => list.length >= 4).sort((a, b) => b.length - a.length);
    const out = ["parcelId,listings,neighborhood,matchedAddress,taxType,unitsOnRecord,bedroomCounts,rentRange,listingIds"];
    for (const list of shared) {
      const np = list[0].nearestParcel ?? {};
      const rents = list.map((e) => e.rent).sort((a, b) => a - b);
      out.push([list[0].parcel?.parcelId, list.length, list[0].neighborhood, np.address?.value, np.buildingType?.value, np.unitsInBuilding?.value ?? np.unitsInBuilding?.note ?? "", [...new Set(list.map((e) => e.beds))].sort().join("/"), `${rents[0]}-${rents[rents.length - 1]}`, list.map((e) => e.listingId).join(" ")].map(q).join(","));
    }
    writeFileSync("docs/review/shared-building-matches.csv", out.join("\n") + "\n");
    console.log(`${shared.length} parcels carry 4 or more shown listings (${shared.reduce((n, l) => n + l.length, 0)} listings) → docs/review/shared-building-matches.csv`);
  } else {
    console.log("commands: status | packets <N|pilot> | check <file> | merge <file> | verify | flags");
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
