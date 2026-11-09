import { readFile } from "node:fs/promises";
import { loadDatasets } from "../../backend/datasets.mjs";
import { slug } from "../refresh-neighborhoods.mjs";

/**
 * @summary Builds the compact reviewed snapshot that both hosted copies of the API read.
 * Syntax: `Object.assign(data, loadDatasets())` merges the optional dataset files onto the
 *   RentSmart snapshot; `const { address, parcelId, longitude, latitude, ...rest }` destructures
 *   the duplicated fields away and keeps everything else.
 * Logic: each report repeats its property's address and coordinates. Replacing those four fields
 *   with a `propertyId` (same key rule as refresh-neighborhoods.mjs: "parcel-<id>" or
 *   "address-<slug>") cuts the gzip from ~3.1 MB to ~1.7 MB without dropping a field, because
 *   backend/api.mjs resolves rows back through `properties`. Rows outside the pilot polygons have
 *   no property and keep their inline fields.
 * Connection: scripts/build-api-worker.mjs embeds this in the Worker bundle;
 *   scripts/build-snapshot-asset.mjs writes it as public/data/snapshot.json.gz so the website can
 *   answer every /api route itself when the hosted API is unreachable (src/data/localApi.ts).
 */
export async function compactSnapshot() {
  const data = JSON.parse(await readFile("backend/data/neighborhoods.json", "utf8"));
  Object.assign(data, loadDatasets());
  const propertyIds = new Set(data.properties.map((p) => p.id));
  data.reports = data.reports.map((r) => {
    const key = r.parcelId ? "parcel-" + r.parcelId : "address-" + slug(r.address);
    if (!propertyIds.has(key)) return r;
    const { address, parcelId, longitude, latitude, ...rest } = r;
    return { ...rest, propertyId: key };
  });
  return data;
}
