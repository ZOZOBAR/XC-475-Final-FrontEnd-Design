import { mkdir, writeFile } from "node:fs/promises";
import { parse } from "csv-parse/sync";

// Syntax: constants hold public URLs and immutable repository commits.
// Logic: fetch public facts, never run someone else's pipeline or court scraper.
// Connection: the generated snapshot is the frontend's single evidence source.
const base = "https://data.boston.gov/api/3/action/";
const ids = {
  violations: "800a2663-1d6a-46e7-9356-bedb70f5332c",
  rentsmart: "dc615ff7-2ff3-416a-922b-f0f334f085d0",
  assessment: "ee73430d-96c0-423e-ad21-c4cfb54c8961",
  requests: "254adca6-64ab-4c5c-9fc0-a6da622be185",
};
const repos = {
  breadon:
    "https://raw.githubusercontent.com/BU-Spark/ds-councilor-breadon-bad-landlords2/cd2b8b1b24137d3e7eb0129911973a5d4ad7db96/",
  software:
    "https://raw.githubusercontent.com/BU-Spark/se-bad-landlords/0489abf9e8cf4aef5a833ddffaa3de2174850ace/",
};

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok)
    throw new Error(`Source request failed: ${response.status}`);
  return response;
}
async function api(action, params) {
  const body = await (
    await get(base + action + "?" + new URLSearchParams(params))
  ).json();
  if (!body.success)
    throw new Error("Boston API returned an unsuccessful response.");
  return body.result;
}
const sql = (query) => api("datastore_search_sql", { sql: query });
const csv = async (url, options = {}) =>
  parse(await (await get(url)).text(), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    ...options,
  });
const count = (rows, field) =>
  Object.entries(
    rows.reduce((totals, row) => {
      const label = row[field] || "Unknown";
      totals[label] = (totals[label] || 0) + 1;
      return totals;
    }, {}),
  )
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);

// Syntax: Map removes only matching signatures; count is computed in code.
// Logic: remove duplicate case/code/date/SAM rows, not all repeated case codes.
// Connection: historical charts show records, never a legal scofflaw criterion.
function distinctViolations(rows) {
  return [
    ...new Map(
      rows.map((row) => [
        JSON.stringify([row.case_no, row.code, row.status_dttm, row.sam_id]),
        row,
      ]),
    ).values(),
  ];
}

const historicUrl =
  repos.breadon + "spring23-team-4/data/BUILDING_WITH_NEIGHBORHOODS.csv";
const rentUrl = repos.breadon + "spring23-team-1/data/rent_prices.csv";
const [
  historicRaw,
  rentRows,
  joinedRows,
  current,
  rentTypes,
  requestTypes,
  rentDates,
] = await Promise.all([
  csv(historicUrl),
  csv(rentUrl, { from_line: 2, relax_column_count: true }),
  csv(repos.software + "data/updated_data.csv"),
  api("datastore_search", { resource_id: ids.violations, limit: "20000" }),
  sql(
    `SELECT neighborhood, violation_type, count(*) AS count FROM "${ids.rentsmart}" WHERE neighborhood IN ('Allston','Brighton') OR neighborhood ILIKE '%fenway%' OR neighborhood ILIKE '%kenmore%' GROUP BY neighborhood, violation_type`,
  ),
  sql(
    `SELECT neighborhood, case_topic, count(*) AS count FROM "${ids.requests}" WHERE neighborhood IN ('Allston','Brighton','Fenway') GROUP BY neighborhood, case_topic`,
  ),
  sql(
    `SELECT min(date) AS earliest, max(date) AS latest FROM "${ids.rentsmart}"`,
  ),
]);
if (current.total !== current.records.length)
  throw new Error(
    "Violation response is incomplete; increase pagination before claiming a full snapshot.",
  );
for (const key of ["case_no", "code", "status_dttm", "sam_id", "neighborhood"])
  if (!(key in historicRaw[0]))
    throw new Error("Historical CSV schema changed: " + key);
const historic = distinctViolations(historicRaw);
const currentRows = distinctViolations(current.records);
const dates = (rows) =>
  rows
    .map((r) => r.status_dttm)
    .filter(Boolean)
    .sort();

// Syntax: async map + Promise.all run independent area queries together.
// Logic: select bounded reports; read the source's owner field without assigning fault.
// Connection: real examples live on the evidence page, never attached to mock homes.
const reports = (
  await Promise.all(
    ["Allston", "Brighton"].map((area) =>
      api("datastore_search", {
        resource_id: ids.rentsmart,
        filters: JSON.stringify({ neighborhood: area }),
        sort: "date desc",
        limit: "6",
      }),
    ),
  )
)
  .flatMap((result) => result.records)
  .map((row) => ({
    id: String(row._id),
    date: row.date,
    type: row.violation_type,
    description: row.description,
    address: row.address,
    area: row.neighborhood,
    parcel: String(row.parcel || ""),
    recordedOwner: row.owner || "Not provided",
    unitResponsibility: "Not established",
    repairStatus: "Not provided",
  }));
const parcels = [...new Set(reports.map((r) => r.parcel).filter(Boolean))];
const assessments = (
  await Promise.all(
    parcels.map((parcel) =>
      api("datastore_search", {
        resource_id: ids.assessment,
        filters: JSON.stringify({ PID: parcel }),
        limit: "20",
      }),
    ),
  )
)
  .flatMap((result) => result.records)
  .map((row) => ({
    parcel: row.PID,
    condoMain: row.CM_ID || null,
    owner: row.OWNER || "Not provided",
    propertyType: row.LU_DESC,
    buildings: row.NUM_BLDGS || null,
    scope:
      "Assessment parcel; not proof of unit ownership or responsibility at the report date",
  }));
const areas = ["Allston", "Brighton", "Fenway / Kenmore"];
const historicAreas = areas.map((area) => {
  const subset = historic.filter((r) => r.neighborhood === area);
  return {
    area,
    records: subset.length,
    cases: new Set(subset.map((r) => r.case_no)).size,
    status: count(subset, "status"),
  };
});
const cleanMoney = (value) => Number(String(value).replace(/[$,]/g, ""));
const rents = rentRows
  .filter((row) =>
    ["02134", "02135", "02115", "02215"].includes(row["ZIP Code"]),
  )
  .map((row) => ({
    zip: row["ZIP Code"],
    area: row.Neighborhood,
    oneBedroom: cleanMoney(row["One-Bedroom"]),
    twoBedroom: cleanMoney(row["Two-Bedroom"]),
  }));
const recordedDates = dates(currentRows);
const snapshot = {
  capturedAt: new Date().toISOString(),
  historical: {
    sourceUrl: historicUrl,
    rawRows: historicRaw.length,
    records: historic.length,
    duplicatesRemoved: historicRaw.length - historic.length,
    earliest: dates(historic)[0],
    latest: dates(historic).at(-1),
    areas: historicAreas,
    status: count(historic, "status"),
  },
  currentViolations: {
    sourceUrl:
      "https://data.boston.gov/dataset/building-and-property-violations1",
    rawRows: current.total,
    records: currentRows.length,
    earliest: recordedDates[0],
    latest: recordedDates.at(-1),
    missingDates: currentRows.filter((r) => !r.status_dttm).length,
    status: count(currentRows, "status"),
  },
  rents: {
    sourceUrl: rentUrl,
    year: 2023,
    effective: "2022-10-01",
    rows: rents,
  },
  rentSmart: {
    sourceUrl: "https://data.boston.gov/dataset/rentsmart",
    earliest: rentDates.records[0].earliest,
    latest: rentDates.records[0].latest,
    counts: rentTypes.records.map((row) => ({
      area: row.neighborhood,
      label: row.violation_type,
      value: Number(row.count),
    })),
    reports,
  },
  requests311: {
    sourceUrl: "https://data.boston.gov/dataset/311-service-requests",
    system: "New system only; legacy not added",
    counts: requestTypes.records.map((row) => ({
      area: row.neighborhood,
      label: row.case_topic || "Unknown",
      value: Number(row.count),
    })),
  },
  assessments,
  sourceAudit: {
    softwareRows: joinedRows.length,
    distinctCaseCode: new Set(
      joinedRows.map((r) => JSON.stringify([r.case_no, r.code])),
    ).size,
    softwareEventDatesAvailable: false,
  },
};
// Syntax: serialize only cleaned public fields and calculated aggregates.
// Logic: all sources must finish before replacing the snapshot.
// Connection: frontend needs no network/credentials; manual refresh is repeatable.
await mkdir("src/data", { recursive: true });
await writeFile(
  "src/data/evidence-snapshot.json",
  JSON.stringify(snapshot, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    historicalRecords: historic.length,
    currentRecords: currentRows.length,
    reports: reports.length,
    assessmentRows: assessments.length,
    capturedAt: snapshot.capturedAt,
  }),
);
