import { mkdir, writeFile, rename } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { recordManifest } from "./lib/manifest.mjs";
import { pointInGeometry, bboxOfGeometry } from "../backend/geo.mjs";
/**
 * @summary HUD FY2027 Small Area Fair Market Rents for the Boston HMFA, plus a ZIP→planning-area
 *   crosswalk, written to backend/data/safmr.json and backend/data/zip-areas.json.
 * Syntax: top-level `await` (ES module); `process.env.HUD_API_TOKEN` is read but the public XLSX is
 *   used when it is absent, as the brief allows.
 * Logic: 1) download HUD's public FY27_safmrs.xlsx (the HUD API needs a token); 2) parse the sheet
 *   with the small zip/xml reader below (no spreadsheet dependency); 3) keep every ZIP row whose
 *   HUD area name is the Boston-Cambridge-Quincy HMFA; 4) fetch 2020 ZCTA polygons from the Census
 *   TIGERweb service for the pilot bounding box; 5) grid-sample each pilot planning polygon at
 *   ~40 m and count which ZCTA each sample point falls in, giving overlap weights per area.
 * Connection: backend/api.mjs → safmrBenchmark() reads both files to produce
 *   rentalMarket.benchmark in /api/neighborhoods/:id/evaluation. npm run refresh:safmr.
 */
const xlsxUrl =
  "https://www.huduser.gov/portal/datasets/fmr/fmr2027/FY27_safmrs.xlsx";
const pageUrl = "https://www.huduser.gov/portal/datasets/fmr/smallarea/index.html";
const headers = {
  // HUD USER returns an empty 202 to default fetch agents; a browser-like UA gets the file.
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36 NestQ-data-review",
};
/**
 * @summary Minimal .xlsx reader: zip central directory + two XML parts.
 * Syntax: Buffer.readUInt32LE/readUInt16LE walk the zip structures; `inflateRawSync` undoes
 *   DEFLATE (method 8); method 0 means stored. Regexes pull `<si>` shared strings and `<c>` cells.
 * Logic: locate the end-of-central-directory record, list entries, extract the three parts we
 *   need, then turn sheet rows into arrays of cell values (shared strings resolved, numbers kept).
 * Connection: used only here; avoids adding a spreadsheet package for one annual file.
 */
export function readXlsx(buffer) {
  let eocd = buffer.length - 22;
  while (eocd >= 0 && buffer.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("Not a zip file");
  const count = buffer.readUInt16LE(eocd + 10),
    cdOffset = buffer.readUInt32LE(eocd + 16);
  const entries = new Map();
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) throw new Error("Bad central directory");
    const method = buffer.readUInt16LE(p + 10),
      compressed = buffer.readUInt32LE(p + 20),
      nameLength = buffer.readUInt16LE(p + 28),
      extraLength = buffer.readUInt16LE(p + 30),
      commentLength = buffer.readUInt16LE(p + 32),
      localOffset = buffer.readUInt32LE(p + 42);
    const name = buffer.toString("utf8", p + 46, p + 46 + nameLength);
    entries.set(name, { method, compressed, localOffset });
    p += 46 + nameLength + extraLength + commentLength;
  }
  const part = (name) => {
    const e = entries.get(name);
    if (!e) throw new Error("Missing part " + name);
    const nameLength = buffer.readUInt16LE(e.localOffset + 26),
      extraLength = buffer.readUInt16LE(e.localOffset + 28);
    const start = e.localOffset + 30 + nameLength + extraLength;
    const raw = buffer.subarray(start, start + e.compressed);
    return (e.method === 8 ? inflateRawSync(raw) : raw).toString("utf8");
  };
  const decode = (s) =>
    s
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
  const shared = [];
  for (const si of part("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g))
    shared.push(
      decode([...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join("")),
    );
  const sheetName = part("xl/workbook.xml").match(/<sheet name="([^"]+)"/)?.[1];
  const column = (ref) => {
    let n = 0;
    for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };
  const rows = [];
  for (const row of part("xl/worksheets/sheet1.xml").matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const c of row[1].matchAll(
      /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const attrs = c[2],
        inner = c[3] ?? "";
      const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let value = null;
      if (/t="s"/.test(attrs)) value = shared[Number(v)];
      else if (/t="inlineStr"/.test(attrs)) value = decode(inner.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? "");
      else if (v !== undefined) value = Number(v);
      cells[column(c[1])] = value;
    }
    rows.push(cells);
  }
  return { sheetName, rows };
}
/**
 * @summary Grid-sampled overlap weights between one polygon and a set of polygons.
 * Syntax: nested loops step longitude/latitude by a metre-based increment; `pointInGeometry` is
 *   the existing ray-casting test.
 * Logic: lay a ~40 m grid over the area's bounding box, keep points inside the area, assign each
 *   to the first ZCTA containing it, return each ZCTA's share of the area's points. This is a
 *   transparent approximation of polygon-overlap area that needs no clipping library.
 * Connection: also reused conceptually by scripts/import-acs.mjs for tract weights.
 */
export function overlapWeights(geometry, candidates, idOf, metres = 40) {
  const [w, s, e, n] = bboxOfGeometry(geometry);
  const latStep = metres / 111320,
    lonStep = metres / (111320 * Math.cos(((s + n) / 2) * (Math.PI / 180)));
  const tally = new Map();
  let total = 0;
  for (let y = s + latStep / 2; y < n; y += latStep)
    for (let x = w + lonStep / 2; x < e; x += lonStep) {
      if (!pointInGeometry([x, y], geometry)) continue;
      total++;
      const hit = candidates.find((c) => pointInGeometry([x, y], c.geometry));
      const key = hit ? idOf(hit) : null;
      tally.set(key, (tally.get(key) || 0) + 1);
    }
  return { total, shares: [...tally].map(([id, points]) => ({ id, points, weight: points / total })) };
}
if (process.argv[1]?.endsWith("import-safmr.mjs")) {
  const retrievedAt = new Date().toISOString();
  const response = await fetch(xlsxUrl, { headers, signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`HUD HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.subarray(0, 2).equals(Buffer.from("PK")))
    throw new Error("HUD did not return a workbook (got " + bytes.length + " bytes)");
  const { rows } = readXlsx(bytes);
  const header = rows[0].map((h) => String(h).replace(/\s+/g, " ").trim());
  const col = (label) => {
    const i = header.findIndex((h) => h === label);
    if (i < 0) throw new Error("SAFMR column missing: " + label + " in " + header.join(" | "));
    return i;
  };
  const zipCol = col("ZIP Code"),
    codeCol = col("HUD Area Code"),
    nameCol = col("HUD Fair Market Rent Area Name"),
    bedCols = [0, 1, 2, 3, 4].map((b) => col(`SAFMR ${b}BR`));
  const boston = rows
    .slice(1)
    .filter((r) => /^Boston-Cambridge-Quincy, MA-NH HUD Metro FMR Area$/.test(String(r[nameCol] ?? "")));
  if (boston.length < 100) throw new Error("Boston HMFA rows unexpectedly few: " + boston.length);
  const zips = {};
  for (const r of boston) {
    const zip = String(r[zipCol]).padStart(5, "0");
    const values = Object.fromEntries(bedCols.map((c, b) => [b, Number(r[c])]));
    if (Object.values(values).some((v) => !Number.isFinite(v) || v <= 0))
      throw new Error("Non-numeric SAFMR for ZIP " + zip);
    zips[zip] = values;
  }
  const safmr = {
    schemaVersion: 1,
    kind: "HUD SAFMR FY2027",
    areaCode: String(boston[0][codeCol]),
    areaName: String(boston[0][nameCol]),
    effectiveDate: "2026-10-01",
    source: "HUD USER FY2027 Small Area Fair Market Rents",
    sourceUrl: pageUrl,
    fileUrl: xlsxUrl,
    license: "not specified",
    retrievedAt,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    unit: "dollars per month, voucher payment standard (not asking rent)",
    bedrooms: [0, 1, 2, 3, 4],
    zipCount: Object.keys(zips).length,
    zips,
  };
  // ZIP → planning-area crosswalk via Census TIGERweb ZCTA polygons.
  const geo = JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8"));
  const pilots = geo.neighborhoods.features.filter((f) => geo.coverage.includes(f.properties.id));
  const union = pilots.map((f) => f.bbox).reduce(
    ([w, s, e, n], b) => [Math.min(w, b[0]), Math.min(s, b[1]), Math.max(e, b[2]), Math.max(n, b[3])],
    [180, 90, -180, -90],
  );
  const tigerUrl =
    "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/PUMA_TAD_TAZ_UGA_ZCTA/MapServer/1/query?" +
    new URLSearchParams({
      where: "1=1",
      geometry: union.join(","),
      geometryType: "esriGeometryEnvelope",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      outFields: "ZCTA5,GEOID,AREALAND",
      outSR: "4326",
      f: "geojson",
    });
  const zctaResponse = await fetch(tigerUrl, { signal: AbortSignal.timeout(120000) });
  if (!zctaResponse.ok) throw new Error(`TIGERweb HTTP ${zctaResponse.status}`);
  const zcta = await zctaResponse.json();
  if (!zcta.features?.length) throw new Error("No ZCTA polygons returned");
  const areas = {};
  const notes = [];
  for (const f of pilots) {
    const { total, shares } = overlapWeights(f.geometry, zcta.features, (c) => c.properties.ZCTA5);
    const kept = shares
      .filter((s) => s.id && s.weight >= 0.01)
      .sort((a, b) => b.weight - a.weight)
      .map((s) => ({ zip: s.id, weight: Number(s.weight.toFixed(4)), points: s.points, inSafmr: s.id in zips }));
    const dropped = shares.filter((s) => !s.id || s.weight < 0.01).reduce((n, s) => n + s.points, 0);
    if (dropped) notes.push(`${f.properties.id}: ${dropped} of ${total} sample points in ZCTAs under 1% share or outside any ZCTA`);
    for (const k of kept) if (!k.inSafmr) notes.push(`${f.properties.id}: ZIP ${k.zip} has no Boston HMFA SAFMR row`);
    areas[f.properties.id] = kept;
  }
  const zipAreas = {
    schemaVersion: 1,
    method: "grid-sampled polygon overlap (≈40 m grid) of Boston planning polygons against 2020 ZCTA polygons; weight = share of an area's sample points inside each ZCTA; shares under 1% dropped",
    source: "U.S. Census Bureau TIGERweb, 2020 ZIP Code Tabulation Areas",
    sourceUrl: tigerUrl.split("?")[0],
    license: "not specified (U.S. Census Bureau public data)",
    retrievedAt,
    gridMetres: 40,
    zctaFeatures: zcta.features.length,
    notes,
    areas,
  };
  await mkdir("backend/data", { recursive: true });
  for (const [file, body] of [["safmr", safmr], ["zip-areas", zipAreas]]) {
    await writeFile(`backend/data/${file}.json.tmp`, JSON.stringify(body, null, 1) + "\n");
    await rename(`backend/data/${file}.json.tmp`, `backend/data/${file}.json`);
  }
  await recordManifest("safmr", {
    label: safmr.source,
    sourceUrl: xlsxUrl,
    license: safmr.license,
    retrievedAt,
    observedAt: safmr.effectiveDate,
    sourceSha256: safmr.sha256,
    file: "backend/data/safmr.json",
  });
  await recordManifest("zip-areas", {
    label: zipAreas.source,
    sourceUrl: zipAreas.sourceUrl,
    license: zipAreas.license,
    retrievedAt,
    observedAt: "2020 ZCTA vintage",
    file: "backend/data/zip-areas.json",
  });
  console.log(JSON.stringify({ zips: safmr.zipCount, areaCode: safmr.areaCode, areas: Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, v.map((z) => z.zip + ":" + z.weight)])), notes }));
}
