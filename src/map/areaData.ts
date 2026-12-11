import { rowToBuilding, type Building } from "../../backend/address.mjs";
import { loadBuildingIndex, loadZip } from "../data/buildingLookup";
import { getAllListingHomes } from "../data/demo";
import { evidenceFor, loadAreaEvidence, loadCardEvidence } from "../data/listingEvidence";
import { loadIsdViolations } from "../data/isdViolations";
import { buildAreaIndexSliced, type AreaIndex } from "./buildings";
import type { AreaConfig } from "./nextConfig";

/**
 * @summary Loads everything one area's roof cards need, once, when the area is first opened.
 * Syntax: an async function with one cached Promise per area id; `Promise.allSettled` lets one
 *   failed file leave the rest usable.
 * Logic: fetch the building index header and the area's ZIP files (City parcel records), the
 *   area's full listing evidence and the building-code violations file; turn the ZIP rows of this
 *   area into Building objects with the site's own rowToBuilding(); then join everything to the
 *   drawn footprints (buildings.ts). Nothing is fetched at page load: only when the visitor is in
 *   an enabled area. A failed download is not cached, so a later visit to the area retries.
 * Connection: called by MapNext.tsx; files are the same static ones the Landlords and listing
 *   pages read (public/buildings/*.json, public/evidence/<area>.json).
 */
const loads = new Map<string, Promise<AreaIndex>>();

export function loadArea(area: AreaConfig, footprints: GeoJSON.Feature[]): Promise<AreaIndex> {
  let p = loads.get(area.id);
  if (!p) {
    p = (async () => {
      const [index, evidence, , ...zips] = await Promise.allSettled([
        loadBuildingIndex(),
        loadAreaEvidence(area.name).catch(() => loadCardEvidence()),
        loadIsdViolations(),
        ...area.zips.map(loadZip),
      ]);
      if (index.status !== "fulfilled") throw new Error("building index unavailable");
      void evidence;
      const parcels: Building[] = [];
      for (const z of zips) {
        if (z.status !== "fulfilled") continue;
        const areaColumn = z.value.columns.indexOf("area");
        for (const row of z.value.rows) if (row[areaColumn] === area.id) parcels.push(rowToBuilding(z.value.columns, row, index.value));
      }
      const homes = getAllListingHomes().filter((h) => h.area === area.name);
      return buildAreaIndexSliced(area.id, footprints, parcels, homes, evidenceFor);
    })();
    p.catch(() => loads.delete(area.id));
    loads.set(area.id, p);
  }
  return p;
}
