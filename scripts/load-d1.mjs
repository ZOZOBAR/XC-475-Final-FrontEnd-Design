import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { buildLoad, toSql } from "./lib/d1-facts.mjs";

/**
 * @summary Writes the SQL that loads the shown listings' facts into the D1 database.
 * Syntax: run as `node scripts/load-d1.mjs [output.sql]` from the repo root. `await import()`
 *   loads backend/summaries.mjs only if that file exists (it arrives with the pre-written
 *   summaries branch). The last line printed is JSON so a person or a script can read the counts.
 * Logic: read Dhruv's files (public/evidence/<area>.json, src/data/listing-quality.json,
 *   public/buildings/violations.json, public/evidence/neighborhoods.json) and, when present,
 *   public/ai/listing-summaries.json; build rows with scripts/lib/d1-facts.mjs; write one SQL
 *   file. This script never talks to Cloudflare: `npm run d1:local` and `npm run d1:remote` hand
 *   the file to wrangler. Run it again after any data refresh; the same files give the same data
 *   version and the same rows.
 * Connection: package.json scripts d1:build, d1:local, d1:remote; docs/backend.md "Cloudflare
 *   Worker and D1". The output folder .cf-build/ is git-ignored.
 */
/** Syntax: exported so backend tests reuse the exact file reading. Logic/Connection: see above. */
export async function readSources(root = ".") {
  const json = (path) => JSON.parse(readFileSync(`${root}/${path}`, "utf8"));
  const dir = `${root}/public/evidence`;
  const areaNames = readdirSync(dir).filter((f) => f.endsWith(".json") && !["index.json", "neighborhoods.json"].includes(f)).sort();
  const summariesPath = "public/ai/listing-summaries.json";
  const packetModule = `${root}/backend/summaries.mjs`;
  const files = [...areaNames.map((f) => `public/evidence/${f}`), "public/evidence/neighborhoods.json", "src/data/listing-quality.json", "public/buildings/violations.json", ...(existsSync(`${root}/${summariesPath}`) ? [summariesPath] : [])];
  return {
    areaFiles: areaNames.map((f) => json(`public/evidence/${f}`)),
    neighborhoods: json("public/evidence/neighborhoods.json"),
    quality: json("src/data/listing-quality.json"),
    violations: json("public/buildings/violations.json"),
    summaries: existsSync(`${root}/${summariesPath}`) ? json(summariesPath) : null,
    summaryPacket: existsSync(packetModule) ? (await import(new URL(packetModule, `file://${process.cwd()}/`).href)).buildSummaryPacket : null,
    sourceSha256: Object.fromEntries(files.map((f) => [f, createHash("sha256").update(readFileSync(`${root}/${f}`)).digest("hex")])),
  };
}

if (process.argv[1]?.endsWith("load-d1.mjs")) {
  const out = process.argv[2] || ".cf-build/d1-data.sql";
  const sources = await readSources();
  const load = buildLoad(sources);
  // One combined sha256 of every input file, recorded in data_meta so the database says exactly
  // which files it was loaded from (the files' own manifests stay in backend/data/manifest.json).
  load.meta.sources_sha256 = createHash("sha256").update(JSON.stringify(sources.sourceSha256)).digest("hex");
  const sql = toSql(load, new Date().toISOString());
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, sql);
  console.log(JSON.stringify({ file: out, bytes: Buffer.byteLength(sql), dataVersion: load.dataVersion, listings: load.listings.length, inScope: Number(load.meta.listings_in_scope), areas: load.areas.length, summaries: load.summaryStats }));
}
