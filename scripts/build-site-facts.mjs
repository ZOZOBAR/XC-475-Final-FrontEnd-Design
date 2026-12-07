/**
 * @summary Writes src/data/site-facts.json: the few whole-site numbers the Home page shows.
 * Syntax: plain Node; reads two JSON files that are already in the repo and writes a third.
 * Logic: the Home page says how many Boston buildings can be looked up. That number must come
 *   from the data, not be typed: it is `counts.indexed` in public/buildings/index.json (one row
 *   per residential building) plus the count of other addresses in public/buildings/other.json
 *   (colleges, commercial and exempt parcels). The RentSmart period end is the date the building
 *   records run to. Nothing is fetched and nothing is estimated.
 * Connection: `npm run refresh:site-facts` (run it after refresh:buildings-index or
 *   refresh:other-parcels). Read by src/HomeStory.tsx; backend/site-facts.test.mjs fails if this
 *   file and the building files disagree.
 */
import { readFileSync, writeFileSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const index = read("../public/buildings/index.json");
const other = read("../public/buildings/other.json");

export const siteFacts = () => ({
  schemaVersion: 1,
  note: "Derived from public/buildings/index.json and other.json by scripts/build-site-facts.mjs. Do not edit by hand.",
  buildings: {
    residential: index.counts.indexed,
    otherAddresses: other.rows.length,
    recordsThrough: index.sources.rentsmart.period.split(" to ")[1],
    indexBuiltAt: index.builtAt,
    source: index.sources.assessment.label + "; " + index.sources.rentsmart.label,
  },
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const facts = siteFacts();
  writeFileSync(new URL("../src/data/site-facts.json", import.meta.url), JSON.stringify(facts, null, 2) + "\n");
  console.log("Wrote src/data/site-facts.json", facts.buildings);
}
