import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { loadDatasets } from "../backend/datasets.mjs";
import { slug } from "./refresh-neighborhoods.mjs";
const target = process.argv[2];
if (!target)
  throw new Error("Usage: node scripts/build-api-worker.mjs OUTPUT_DIRECTORY");
const data = JSON.parse(
  await readFile("backend/data/neighborhoods.json", "utf8"),
);
// Same optional datasets the local server loads (listings, destinations, SAFMR, buildings, ACS).
Object.assign(data, loadDatasets());
/**
 * @summary Shrinks report rows for the Worker without losing any field.
 * Syntax: the property key is rebuilt with the same rule refresh-neighborhoods.mjs uses
 *   ("parcel-<id>" or "address-<slug>"); `const { address, parcelId, longitude, latitude, ...rest }`
 *   destructures the duplicated fields away and keeps everything else.
 * Logic: each report repeats its property's address and coordinates. Replacing those four fields
 *   with a `propertyId` cuts the embedded snapshot from ~3.1 MB to ~1.7 MB (base64 of gzip), which
 *   keeps the bundle under the 3 MB Worker limit while /api/reports still returns full rows:
 *   backend/api.mjs resolves them back through `properties`. Rows whose point is outside the pilot
 *   polygons (no property) keep their inline fields, so nothing is dropped.
 * Connection: the earlier builder stripped address/parcel/coordinates outright, which made a
 *   record explorer impossible on the Worker. backend/worker.test.mjs checks the round trip.
 */
const propertyIds = new Set(data.properties.map((p) => p.id));
data.reports = data.reports.map((r) => {
  const key = r.parcelId ? "parcel-" + r.parcelId : "address-" + slug(r.address);
  if (!propertyIds.has(key)) return r;
  // eslint-disable-next-line no-unused-vars
  const { address, parcelId, longitude, latitude, ...rest } = r;
  return { ...rest, propertyId: key };
});
const sources = await Promise.all(
  ["backend/geo.mjs", "backend/api.mjs", "backend/worker.mjs"].map((f) =>
    readFile(f, "utf8"),
  ),
);
const code = sources
  .map((s) =>
    s
      .replace(/^import .*?;\n/gm, "")
      .replace(/^export (?=(function|class|const) )/gm, ""),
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
    datasets: Object.keys(loadDatasets()),
  }),
);
