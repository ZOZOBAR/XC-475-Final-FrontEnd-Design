import { writeFile } from "node:fs/promises";

// Syntax: fetch/async obtain public records; fixed IDs identify the source feeds.
// Logic: keep this new snapshot separate so other pages do not change.
// Connection: the Landlords lab imports aggregates and bounded examples only.
const api = "https://data.boston.gov/api/3/action/";
const ids = {
  rent: "dc615ff7-2ff3-416a-922b-f0f334f085d0",
  bpv: "800a2663-1d6a-46e7-9356-bedb70f5332c",
  assessment: "ee73430d-96c0-423e-ad21-c4cfb54c8961",
};
const areas = ["Allston", "Brighton", "Mission Hill", "Dorchester"];
const years = [2024, 2025, 2026];
async function get(action, parameters) {
  const response = await fetch(
    api + action + "?" + new URLSearchParams(parameters),
    { signal: AbortSignal.timeout(45000) },
  );
  if (!response.ok)
    throw new Error(
      "Source HTTP " + response.status + ": " + (await response.text()),
    );
  const body = await response.json();
  if (!body.success) throw new Error("Source query failed");
  return body.result;
}
const query = (sql) => get("datastore_search_sql", { sql });
const [mix, dates] = await Promise.all([
  query(
    `SELECT neighborhood, left(date, 7) AS month, violation_type, count(*) AS count FROM "${ids.rent}" WHERE date >= '2024-01-01' AND neighborhood IN ('Allston','Brighton','Mission Hill','Dorchester') GROUP BY neighborhood, month, violation_type ORDER BY month`,
  ),
  query(`SELECT min(date) AS earliest, max(date) AS latest FROM "${ids.rent}"`),
]);
// Syntax: offset pagination guarantees that the BPV aggregate is complete.
// Logic: identical case/code/date/SAM signatures are counted once.
// Connection: code-family context is citywide, not falsely joined to a landlord.
let records = [],
  total = Infinity;
for (let offset = 0; offset < total; offset += 20000) {
  const page = await get("datastore_search", {
    resource_id: ids.bpv,
    limit: "20000",
    offset: String(offset),
  });
  records.push(...page.records);
  total = page.total;
}
if (records.length !== total) throw new Error("Incomplete BPV response");
const distinct = [
  ...new Map(
    records.map((row) => [
      JSON.stringify([row.case_no, row.code, row.status_dttm, row.sam_id]),
      row,
    ]),
  ).values(),
];
const family = (code) =>
  /^(CMR410|CRM410)/i.test(code)
    ? "Sanitary code"
    : /^780/.test(code)
      ? "Building code"
      : /^527/.test(code)
        ? "Fire code"
        : "Other / unmapped";
const codeCounts = new Map();
for (const row of distinct) {
  const year = String(row.status_dttm || "").slice(0, 4);
  if (!years.includes(Number(year))) continue;
  const key = JSON.stringify([
    year,
    family(row.code || ""),
    row.status || "Unknown",
  ]);
  codeCounts.set(key, (codeCounts.get(key) || 0) + 1);
}
// Syntax: sequential group requests bound load; exact parcel queries preserve IDs.
// Logic: six examples per area/year; no owner ranking or student-level records.
// Connection: a clicked record can show its assessment connection and unknowns.
const reports = [];
for (const area of areas)
  for (const year of years) {
    const data = await query(
      `SELECT * FROM "${ids.rent}" WHERE neighborhood = '${area}' AND date >= '${year}-01-01' AND date < '${year + 1}-01-01' ORDER BY date DESC, _id DESC LIMIT 6`,
    );
    for (const row of data.records)
      reports.push({
        id: String(row._id),
        area,
        year,
        date: row.date,
        type: row.violation_type,
        address: row.address,
        description: row.description,
        parcel: String(row.parcel || ""),
        owner: row.owner || "Not provided",
      });
  }
const assessments = [];
for (const parcel of new Set(
  reports.map((row) => row.parcel).filter(Boolean),
)) {
  const data = await get("datastore_search", {
    resource_id: ids.assessment,
    filters: JSON.stringify({ PID: parcel }),
    limit: "100",
  });
  if (data.total !== data.records.length)
    throw new Error("Incomplete parcel response");
  assessments.push(
    ...data.records.map((row) => ({
      parcel: String(row.PID),
      owner: row.OWNER || "Not provided",
      condoMain: row.CM_ID || null,
      propertyType: row.LU_DESC || "Unknown",
    })),
  );
}
const snapshot = {
  capturedAt: new Date().toISOString(),
  areas,
  years,
  rentSmart: {
    source: "https://data.boston.gov/dataset/rentsmart",
    resourceId: ids.rent,
    ...dates.records[0],
    monthly: mix.records.map((row) => ({
      area: row.neighborhood,
      month: row.month,
      type: row.violation_type,
      count: Number(row.count),
    })),
    reports,
  },
  bpv: {
    source: "https://data.boston.gov/dataset/building-and-property-violations1",
    raw: total,
    distinct: distinct.length,
    missingDates: distinct.filter((row) => !row.status_dttm).length,
    codes: [...codeCounts].map(([key, count]) => {
      const [year, label, status] = JSON.parse(key);
      return { year: Number(year), label, status, count };
    }),
  },
  assessments: {
    source: "https://data.boston.gov/dataset/property-assessment",
    fiscalYear: 2026,
    rows: assessments,
  },
};
await writeFile(
  "src/data/landlord-snapshot.json",
  JSON.stringify(snapshot, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    monthlyRows: snapshot.rentSmart.monthly.length,
    reports: reports.length,
    parcels: assessments.length,
    bpv: distinct.length,
    captured: snapshot.capturedAt,
  }),
);
