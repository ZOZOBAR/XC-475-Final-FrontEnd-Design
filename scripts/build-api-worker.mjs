import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
const target = process.argv[2];
if (!target)
  throw new Error("Usage: node scripts/build-api-worker.mjs OUTPUT_DIRECTORY");
const data = JSON.parse(
  await readFile("backend/data/neighborhoods.json", "utf8"),
);
data.listings = JSON.parse(
  await readFile("src/data/listings-snapshot.json", "utf8"),
);
// Retain the fields actually used by chart queries; drop duplicated address data.
data.reports = data.reports.map(({ id, date, neighborhoodId, type }) => ({
  id,
  date,
  neighborhoodId,
  type,
}));
const sources = await Promise.all(
  ["backend/geo.mjs", "backend/api.mjs", "backend/worker.mjs"].map((f) =>
    readFile(f, "utf8"),
  ),
);
const code = sources
  .map((s) =>
    s
      .replace(/^import .*?;\n/gm, "")
      .replace(/^export (?=(function|class) )/gm, ""),
  )
  .join("\n");
const bundle =
  "const SNAPSHOT_GZIP=" +
  JSON.stringify(gzipSync(JSON.stringify(data)).toString("base64")) +
  ";\n" +
  code;
await mkdir(target + "/server", { recursive: true });
await mkdir(target + "/.openai", { recursive: true });
await writeFile(target + "/server/index.js", bundle);
await copyFile("backend/hosting.json", target + "/.openai/hosting.json");
console.log(
  JSON.stringify({
    bytes: Buffer.byteLength(bundle),
    capturedAt: data.capturedAt,
  }),
);
