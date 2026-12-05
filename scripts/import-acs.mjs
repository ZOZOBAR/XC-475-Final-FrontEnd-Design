import { mkdir, writeFile, rename, readFile } from "node:fs/promises";
import { recordManifest } from "./lib/manifest.mjs";
import { pointInGeometry, bboxOfGeometry } from "../backend/geo.mjs";
/**
 * @summary Census ACS 2020–2024 5-year tract tables, area-weighted to Boston planning areas →
 *   backend/data/acs-context.json.
 * Syntax: `process.argv` flags: `--fixture DIR` reads DIR/acs.json (Census API rows), DIR/tracts.geojson
 *   and DIR/neighborhoods.json instead of the network; `--out PATH` overrides the output file.
 *   The Census API returns an array of arrays whose first row is the header.
 * Logic: 1) fetch the 21 variables below for every Suffolk County tract (the API now requires
 *   CENSUS_API_KEY; without it the script exits with code 2 and the API keeps saying coming_later);
 *   2) fetch tract polygons from Census TIGERweb for the pilot bounding box; 3) for each pilot area,
 *   grid-sample the area and each touching tract to get `fraction` = share of the tract that lies
 *   inside the area; 4) counts are summed as count × fraction (areal interpolation); the median
 *   gross rent is a renter-household-weighted mean of tract medians, labelled as such; 5) `overlap`
 *   = share of contributing tracts' households that fall inside the area; the API marks measures
 *   not_verified when it is under 60%.
 * Connection: backend/api.mjs → acsContext() serves /api/neighborhoods/:id/context and the
 *   `context` block of the evaluation response. npm run refresh:acs. Tested with fixtures in
 *   backend/fixtures/acs by backend/datasets.test.mjs.
 */
export const variables = {
  B01003_001E: "Total population",
  B25064_001E: "Median gross rent (dollars)",
  B25070_001E: "Renter households with rent as % of income: total",
  B25070_007E: "Rent 30.0–34.9% of income",
  B25070_008E: "Rent 35.0–39.9% of income",
  B25070_009E: "Rent 40.0–49.9% of income",
  B25070_010E: "Rent 50% or more of income",
  B25070_011E: "Rent burden not computed",
  B25003_001E: "Occupied housing units",
  B25003_002E: "Owner-occupied",
  B25003_003E: "Renter-occupied",
  B08301_001E: "Workers 16+",
  B08301_002E: "Car, truck or van",
  B08301_010E: "Public transportation",
  B08301_018E: "Bicycle",
  B08301_019E: "Walked",
  B08301_021E: "Worked from home",
  B14007_001E: "Population 3+",
  B14007_002E: "Enrolled in school",
  B14007_017E: "Enrolled: college, undergraduate",
  B14007_018E: "Enrolled: graduate or professional",
};
const asOf = "2020-2024 ACS 5-year";
const acsUrl =
  "https://api.census.gov/data/2024/acs/acs5?" +
  new URLSearchParams({
    get: "NAME," + Object.keys(variables).join(","),
    for: "tract:*",
    in: "state:25 county:025",
  });
const tractUrl =
  "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0/query";
const arg = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? process.argv[i + 1] : null;
};
/**
 * @summary Counts ~grid points inside a polygon, optionally bucketed by a second polygon set.
 * Syntax: generator-free loops; `bucket(point)` returns a key or null.
 * Logic: the same ~metres grid as import-safmr.mjs so tract and area samples are comparable.
 * Connection: used twice per area: once over the area (bucketed by tract) and once per tract alone.
 */
export function samplePoints(geometry, metres, bucket = () => "all") {
  const [w, s, e, n] = bboxOfGeometry(geometry);
  const latStep = metres / 111320,
    lonStep = metres / (111320 * Math.cos(((s + n) / 2) * (Math.PI / 180)));
  const tally = new Map();
  for (let y = s + latStep / 2; y < n; y += latStep)
    for (let x = w + lonStep / 2; x < e; x += lonStep) {
      if (!pointInGeometry([x, y], geometry)) continue;
      const key = bucket([x, y]);
      if (key !== null) tally.set(key, (tally.get(key) || 0) + 1);
    }
  return tally;
}
const num = (v) => {
  const n = Number(v);
  // Census uses large negative sentinels (e.g. -666666666) for suppressed estimates.
  return Number.isFinite(n) && n >= 0 ? n : null;
};
/**
 * @summary Pure aggregation from API rows + tract polygons + area polygons to the output shape.
 * Syntax: `rows[0]` is the header; a Map from GEOID to a variable object; `Object.fromEntries`.
 * Logic: per area, find tracts whose polygon shares sample points with the area, compute each
 *   tract's inside-fraction, then weight. Shares are rounded to three decimals, dollars to whole.
 * Connection: exported so the fixture test can call it without the network.
 */
export function aggregate(rows, tracts, areas, metres = 60) {
  const header = rows[0];
  const col = (name) => header.indexOf(name);
  const byGeoid = new Map();
  for (const r of rows.slice(1)) {
    const geoid = r[col("state")] + r[col("county")] + r[col("tract")];
    byGeoid.set(
      geoid,
      Object.fromEntries(
        Object.keys(variables).map((v) => [v, num(r[col(v)])]),
      ),
    );
  }
  const features = tracts.features.filter((f) => byGeoid.has(f.properties.GEOID));
  const result = {};
  for (const area of areas) {
    const id = area.properties.id;
    const inArea = samplePoints(area.geometry, metres, (p) => {
      const hit = features.find((f) => pointInGeometry(p, f.geometry));
      return hit ? hit.properties.GEOID : null;
    });
    const contributing = [...inArea].map(([geoid, points]) => {
      const tract = features.find((f) => f.properties.GEOID === geoid);
      const tractPoints = samplePoints(tract.geometry, metres).get("all") || 1;
      const v = byGeoid.get(geoid);
      return {
        geoid,
        name: tract.properties.NAME ?? null,
        fraction: Math.min(1, points / tractPoints),
        households: v.B25003_001E ?? 0,
        values: v,
      };
    });
    const sum = (key, weightBy = (t) => t.fraction) =>
      contributing.reduce((s, t) => s + (t.values[key] ?? 0) * weightBy(t), 0);
    const share = (num, den) => (den > 0 ? Number((num / den).toFixed(3)) : null);
    const hh = contributing.reduce((s, t) => s + t.households, 0);
    const overlap = hh
      ? Number((contributing.reduce((s, t) => s + t.households * t.fraction, 0) / hh).toFixed(3))
      : 0;
    const renterWeights = contributing.filter((t) => t.values.B25064_001E !== null);
    const renterTotal = renterWeights.reduce((s, t) => s + (t.values.B25003_003E ?? 0) * t.fraction, 0);
    const medianRents = renterWeights.map((t) => t.values.B25064_001E);
    const burdenDen = sum("B25070_001E") - sum("B25070_011E");
    result[id] = {
      overlap,
      tracts: contributing
        .map(({ geoid, name, fraction, households }) => ({ geoid, name, fraction: Number(fraction.toFixed(3)), households }))
        .sort((a, b) => b.fraction - a.fraction),
      measures: {
        medianGrossRent: {
          weightedMean: renterTotal
            ? Math.round(renterWeights.reduce((s, t) => s + t.values.B25064_001E * (t.values.B25003_003E ?? 0) * t.fraction, 0) / renterTotal)
            : null,
          min: medianRents.length ? Math.min(...medianRents) : null,
          max: medianRents.length ? Math.max(...medianRents) : null,
          unit: "dollars per month",
          note: "Renter-household-weighted mean of tract medians (B25064); not a true area median.",
        },
        rentBurden: {
          share30PlusPercent: share(
            sum("B25070_007E") + sum("B25070_008E") + sum("B25070_009E") + sum("B25070_010E"),
            burdenDen,
          ),
          renterHouseholdsComputed: Math.round(burdenDen),
          note: "Share of renter households paying 30% or more of income on gross rent (B25070).",
        },
        tenure: {
          occupiedUnits: Math.round(sum("B25003_001E")),
          renterShare: share(sum("B25003_003E"), sum("B25003_001E")),
          ownerShare: share(sum("B25003_002E"), sum("B25003_001E")),
          note: "Occupied housing units by tenure (B25003).",
        },
        commuteMode: {
          workers: Math.round(sum("B08301_001E")),
          car: share(sum("B08301_002E"), sum("B08301_001E")),
          publicTransit: share(sum("B08301_010E"), sum("B08301_001E")),
          bicycle: share(sum("B08301_018E"), sum("B08301_001E")),
          walked: share(sum("B08301_019E"), sum("B08301_001E")),
          workedFromHome: share(sum("B08301_021E"), sum("B08301_001E")),
          note: "Means of transportation to work for resident workers (B08301); not travel time.",
        },
        population: {
          total: Math.round(sum("B01003_001E")),
          note: "Resident population (B01003), tract counts area-weighted to the planning boundary.",
        },
        schoolEnrollment: {
          population3Plus: Math.round(sum("B14007_001E")),
          enrolledShare: share(sum("B14007_002E"), sum("B14007_001E")),
          collegeOrGraduateShare: share(sum("B14007_017E") + sum("B14007_018E"), sum("B14007_001E")),
          note: "School enrollment by level for residents (B14007); students living elsewhere are not counted here.",
        },
      },
    };
  }
  return result;
}
if (process.argv[1]?.endsWith("import-acs.mjs")) {
  const fixture = arg("--fixture"),
    out = arg("--out") ?? "backend/data/acs-context.json";
  const retrievedAt = new Date().toISOString();
  let rows, tracts, geo;
  let sourceNote = null;
  let sourceUrl = "https://api.census.gov/data/2024/acs/acs5";
  // Logic: --all-areas builds every Boston planning area (citywide listings), not only the 4 pilots.
  const pick = (g) => g.neighborhoods.features.filter((f) => process.argv.includes("--all-areas") || g.coverage.includes(f.properties.id));
  if (fixture) {
    rows = JSON.parse(await readFile(fixture + "/acs.json", "utf8"));
    tracts = JSON.parse(await readFile(fixture + "/tracts.geojson", "utf8"));
    geo = JSON.parse(await readFile(fixture + "/neighborhoods.json", "utf8"));
  } else {
    /**
     * @summary Two real sources for the same ACS 5-year tract tables.
     * Syntax: `--source censusreporter` picks the keyless Census Reporter API; the default is
     *   api.census.gov, which needs CENSUS_API_KEY. `B25064_001E` ↔ Census Reporter column `B25064001`.
     * Logic: Census Reporter republishes the Census Bureau's ACS release unchanged, so its tract
     *   estimates are rebuilt into the Census API's array-of-arrays shape and the rest of the
     *   script (aggregate) is identical. The release id it reports is checked against `asOf`.
     * Connection: `sourceNote` and `sourceUrl` below land in acs-context.json and the manifest.
     */
    if (arg("--source") === "censusreporter" || process.argv.includes("--source=censusreporter")) {
      const tables = [...new Set(Object.keys(variables).map((v) => v.split("_")[0]))];
      const crUrl = `https://api.censusreporter.org/1.0/data/show/acs2024_5yr?table_ids=${tables.join(",")}&geo_ids=140%7C05000US25025`;
      // Logic: Census Reporter refuses Node's default client (HTTP 403), so the reply can be saved
      //   first with `curl -o cr.json "<crUrl>"` and passed as --cr-file cr.json.
      const crFile = arg("--cr-file");
      let cr;
      if (crFile) cr = JSON.parse(await readFile(crFile, "utf8"));
      else {
        const r = await fetch(crUrl, { signal: AbortSignal.timeout(120000) });
        if (!r.ok) throw new Error(`Census Reporter HTTP ${r.status}. Save the reply with: curl -o cr.json "${crUrl}" and re-run with --cr-file cr.json`);
        cr = await r.json();
      }
      if (cr.release?.id !== "acs2024_5yr") throw new Error("Unexpected ACS release: " + cr.release?.id);
      const names = Object.keys(variables);
      rows = [["NAME", ...names, "state", "county", "tract"]];
      for (const [geoid, t] of Object.entries(cr.data)) {
        const fips = geoid.split("US")[1];
        rows.push([
          cr.geography[geoid]?.name ?? null,
          ...names.map((v) => {
            const [table, colNo] = v.replace(/E$/, "").split("_");
            const x = t[table]?.estimate?.[table + colNo];
            // A missing estimate becomes the Census suppression sentinel so num() reads it as null, not 0.
            return x === null || x === undefined ? "-666666666" : String(x);
          }),
          fips.slice(0, 2), fips.slice(2, 5), fips.slice(5),
        ]);
      }
      sourceNote = "Retrieved through the Census Reporter API (keyless republication of the same Census Bureau release).";
      sourceUrl = "https://api.censusreporter.org/1.0/data/show/acs2024_5yr";
    } else {
    const key = process.env.CENSUS_API_KEY;
    if (!key) {
      console.error(
        "CENSUS_API_KEY is required: api.census.gov now redirects keyless requests to a 'Missing Key' page. Request a free key at https://api.census.gov/data/key_signup.html and re-run (or use --source censusreporter). The API keeps answering coming_later until then.",
      );
      process.exit(2);
    }
    const r = await fetch(acsUrl + "&key=" + encodeURIComponent(key), { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`Census API HTTP ${r.status}`);
    rows = await r.json();
    }
    geo = JSON.parse(await readFile("backend/data/neighborhoods.json", "utf8"));
    const pilots = pick(geo);
    const union = pilots.map((f) => f.bbox).reduce(
      ([w, s, e, n], b) => [Math.min(w, b[0]), Math.min(s, b[1]), Math.max(e, b[2]), Math.max(n, b[3])],
      [180, 90, -180, -90],
    );
    const t = await fetch(
      tractUrl + "?" + new URLSearchParams({
        where: "1=1",
        geometry: union.join(","),
        geometryType: "esriGeometryEnvelope",
        inSR: "4326",
        spatialRel: "esriSpatialRelIntersects",
        outFields: "GEOID,NAME,AREALAND",
        outSR: "4326",
        f: "geojson",
      }),
      { signal: AbortSignal.timeout(120000) },
    );
    if (!t.ok) throw new Error(`TIGERweb HTTP ${t.status}`);
    tracts = await t.json();
  }
  const areas = pick(geo);
  const snapshot = {
    schemaVersion: 1,
    asOf,
    source: "U.S. Census Bureau, American Community Survey 2020–2024 5-year estimates (tract)",
    sourceUrl,
    sourceNote,
    tractSourceUrl: tractUrl,
    license: "not specified (U.S. Census Bureau public data)",
    retrievedAt,
    fixture: fixture ? "FIXTURE DATA — not real estimates" : null,
    method:
      "Grid-sampled areal interpolation (~60 m): each tract's count is multiplied by the share of the tract's sample points that fall inside the planning polygon; overlap = household-weighted mean of those shares across contributing tracts.",
    variables,
    areas: aggregate(rows, tracts, areas),
  };
  await mkdir(out.split("/").slice(0, -1).join("/") || ".", { recursive: true });
  await writeFile(out + ".tmp", JSON.stringify(snapshot, null, 1) + "\n");
  await rename(out + ".tmp", out);
  if (!fixture)
    await recordManifest("acs-context", {
      label: snapshot.source,
      sourceUrl: snapshot.sourceUrl,
      license: snapshot.license,
      retrievedAt,
      observedAt: asOf,
      file: out,
    });
  console.log(JSON.stringify({ out, areas: Object.fromEntries(Object.entries(snapshot.areas).map(([k, v]) => [k, { overlap: v.overlap, tracts: v.tracts.length }])) }));
}
