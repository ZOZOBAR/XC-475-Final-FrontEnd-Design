/**
 * @summary Re-runs the automatic honesty check over every stored place card of an area and
 *   prints the counts (brief 18 §4c "Checks").
 * Syntax: `node scripts/check-places.mjs [area] [--sample N]`; exit code 1 when a stored record
 *   no longer matches what the check produces today, or when the public file shows a
 *   description or fact the check would not keep.
 * Logic: for each written place the stored model answer and stored passages go through
 *   checkPlace() again; the result must equal the stored record (so a rule change, or a file
 *   edited by hand, is caught). Then the public file is compared: every description and fact in
 *   it must be the kept one. `--sample N` prints N descriptions with their passages for reading.
 * Connection: backend/places-check.mjs (the rules); backend/data/places/<area>.written.json and
 *   public/places/<area>.json (written by scripts/prewrite-places.mjs).
 */
import { readFileSync } from "node:fs";
import { checkPlace } from "../backend/places-check.mjs";

const args = process.argv.slice(2);
const areaId = args[0] && !args[0].startsWith("--") ? args[0] : "fenway";
const sample = args.includes("--sample") ? Number(args[args.indexOf("--sample") + 1]) : 0;
const osm = JSON.parse(readFileSync(`backend/data/places/${areaId}.osm.json`, "utf8"));
const written = JSON.parse(readFileSync(`backend/data/places/${areaId}.written.json`, "utf8"));
const shown = JSON.parse(readFileSync(`public/places/${areaId}.json`, "utf8"));
const byId = new Map(osm.places.map((p) => [p.id, p]));
const publicById = new Map(shown.places.map((p) => [p.id, p]));

const counts = { full: 0, partial: 0, "osm-only": 0, unconfirmed: 0, closed: 0 };
const dropped = { description: 0, hours: 0, address: 0, kind: 0, price: 0 };
const problems = [];
for (const [id, w] of Object.entries(written.places)) {
  const place = byId.get(id);
  if (!place) continue; // the OSM list was refreshed and this place is gone; the public file does not show it
  const again = checkPlace(place, w.answer, w.sources, w.review ?? null);
  if (JSON.stringify(again) !== JSON.stringify(w.record)) problems.push(`${id} ${w.name}: the stored record differs from today's check`);
  const pub = publicById.get(id);
  if (pub && (pub.description !== again.description || JSON.stringify(pub.facts) !== JSON.stringify(again.facts) || pub.status !== again.status)) problems.push(`${id} ${w.name}: the public file shows something the check does not keep (rebuild with --build-only)`);
  counts[again.status]++;
  for (const d of again.dropped) dropped[d]++;
}
const notWritten = osm.places.filter((p) => !written.places[p.id]).length;
console.log(`${areaId}: ${Object.keys(written.places).length} written of ${osm.places.length} places (${notWritten} not written: OpenStreetMap only)`);
console.log("cards:", counts);
console.log("dropped by the check:", dropped);
if (sample) {
  const withText = Object.entries(written.places).filter(([, w]) => w.record.description);
  const step = Math.max(1, Math.floor(withText.length / sample));
  for (const [id, w] of withText.filter((_, i) => i % step === 0).slice(0, sample)) {
    console.log(`\n== ${w.name} (${id}, ${w.record.status})\n   ${w.record.description}`);
    for (const s of w.sources) for (const t of s.snippets) console.log(`   [${s.site}] ${t.slice(0, 330)}`);
  }
}
if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log("Every stored card matches the check.");
