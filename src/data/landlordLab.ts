import snapshot from "./landlord-snapshot.json" with { type: "json" };
import context from "./landlord-context.json" with { type: "json" };

// Syntax: inferred JSON types and pure reducers keep the data contract small.
// Logic: one selected scope powers graphs, examples and scripted explanations.
// Connection: the evidence lab and shared neighborhood panels use this snapshot.
export const lab = snapshot;
export const publicContext = context;
export type LabReport = (typeof lab.rentSmart.reports)[number];
export type Scope = { area: string; year: number; type: string; month: string };
export const number = (value: number) => value.toLocaleString("en-US");
export const monthLabel = (value: string) =>
  new Date(value + "-01T12:00:00").toLocaleDateString("en-US", {
    month: "short",
  });
export const typeOptions = [
  "All types",
  ...new Set(lab.rentSmart.monthly.map((row) => row.type)),
];
/**
 * @summary RentSmart monthly count rows matching a scope (area, year, type, month).
 * Syntax: default parameters `ignoreType = false` / `ignoreMonth = false` let callers drop a filter.
 * Logic: keep rows for the area and year, then the type unless "All types"/ignored, then the month
 *   if one is set and not ignored. Pure: never changes the snapshot.
 * Connection: LandlordLab.tsx totals, neighborhoodEvidence.ts, monthlyRows/typeRows/demoReview
 *   below, and tests/data.spec.ts.
 */
export function scopedRows(
  scope: Scope,
  ignoreType = false,
  ignoreMonth = false,
) {
  return lab.rentSmart.monthly.filter(
    (row) =>
      row.area === scope.area &&
      row.month.startsWith(String(scope.year)) &&
      (ignoreType || scope.type === "All types" || row.type === scope.type) &&
      (ignoreMonth || !scope.month || row.month === scope.month),
  );
}
/**
 * @summary Twelve-month chart series for the scope's year, cut off at the snapshot's latest month.
 * Syntax: `Array.from({ length: 12 }, (_, i) => ...)` builds "YYYY-MM" keys; `padStart` zero-pads.
 * Logic: each month's value sums scopedRows for that month (the scope's own month is replaced),
 *   so months with no records show 0 instead of disappearing.
 * Connection: LandlordLab.tsx and NeighborhoodEvidencePanel.tsx charts; checked in tests/data.spec.ts.
 */
export function monthlyRows(scope: Scope) {
  const currentMonth = lab.rentSmart.latest.slice(0, 7);
  return Array.from(
    { length: 12 },
    (_, i) => `${scope.year}-${String(i + 1).padStart(2, "0")}`,
  )
    .filter((month) => month <= currentMonth)
    .map((month) => ({
      label: month,
      value: scopedRows({ ...scope, month }, false, false).reduce(
        (sum, row) => sum + row.count,
        0,
      ),
    }));
}
/**
 * @summary Report-type totals for the scope, largest first, as chart rows.
 * Syntax: a `Map<string, number>` accumulates counts; `[...totals]` spreads it to [key, value] pairs.
 * Logic: uses scopedRows(scope, true) so the type filter is ignored and every type is compared.
 * Connection: LandlordLab.tsx and NeighborhoodEvidencePanel.tsx charts; checked in tests/data.spec.ts.
 */
export function typeRows(scope: Scope) {
  const totals = new Map<string, number>();
  for (const row of scopedRows(scope, true))
    totals.set(row.type, (totals.get(row.type) || 0) + row.count);
  return [...totals]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}
/**
 * @summary Public example reports for a scope, filtered by a case-insensitive address/owner search.
 * Syntax: a template literal joins address and owner so one `.includes` covers both fields.
 * Logic: match area, year, type (unless "All types"), month prefix, then the search text.
 * Connection: LandlordLab.tsx and NeighborhoodEvidencePanel.tsx pass it to RecordBrowser;
 *   RecordExplorer.tsx shows 10 of them when the /api/reports request fails.
 */
export function examples(scope: Scope, search: string) {
  return lab.rentSmart.reports.filter(
    (row) =>
      row.area === scope.area &&
      row.year === scope.year &&
      (scope.type === "All types" || row.type === scope.type) &&
      (!scope.month || row.date.startsWith(scope.month)) &&
      `${row.address} ${row.owner}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
}

// Syntax: functions return strings derived from selected counts and fixed scripts.
// Logic: AI is simulated; numbers remain source-based, causes/repairs unknown.
// Connection: changing scope resets the review so no old answer looks current.
export function demoReview(
  scope: Scope,
  mode: string,
  variant: number,
  lens = "reports",
) {
  const rows = scopedRows(scope);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const months = monthlyRows({ ...scope, month: "" });
  const peak = [...months].sort((a, b) => b.value - a.value)[0];
  const subject = `${scope.area}, ${scope.month || scope.year}`;
  const fact =
    lens === "students"
      ? `${number(publicContext.student.totalCity)} Boston students lived off-campus, not at home, in the 2023 report.`
      : lens === "codes"
        ? `${number(lab.bpv.codes.filter((row) => row.year === scope.year).reduce((sum, row) => sum + row.count, 0))} citywide building/property violation records dated ${scope.year}. Neighborhood/type filters do not apply to this chart.`
        : `${number(total)} ${scope.type === "All types" ? "source records across distinct report types" : scope.type.toLowerCase()} in ${subject}.`;
  const stories: Record<string, string[]> = {
    Renter: [
      "Imagine you have two tours tomorrow. These records help you prepare better questions; they cannot tell you what a particular apartment feels like today.",
      "You have just arrived in Boston and want to sign quickly. Pause long enough to ask which unit a report concerns and what was fixed.",
      "Picture your first week after moving in. A useful review would turn a dated issue into a repair-history question, rather than promise the home is problem-free.",
      "A busy month on a graph can look worrying. It may reflect reporting or enforcement activity; raw counts are not your personal risk.",
    ],
    "City staff": [
      "Imagine a staff member reviewing a morning queue. This view can surface patterns to inspect, but it is not an urgency score or a list of confirmed unresolved cases.",
      "A follow-up team needs the last inspection, action and repair verification. These public records do not supply that complete case history.",
      "For earlier rental-registration outreach, first confirm rental use and registry status. An assessment owner or complaint alone cannot establish noncompliance.",
      "Use the selected period to plan a closer look. Changing reporting coverage or a partial month can change the apparent trend.",
    ],
    Owner: [
      "Imagine an owner checking a record attached to their address. They should be able to see the source, correct an identity mismatch and explain repairs with evidence.",
      "A condo building can contain several owners. A street-address match must not assign every complaint to every owner.",
      "The FY2026 owner name may differ from the owner at the event date. Confirm the timeline and managing agent before attributing responsibility.",
      "A closed source label and a verified repair are different things. Keep the documentation that explains what actually happened.",
    ],
    Researcher: [
      "This is a descriptive snapshot. It cannot establish that students, landlords or new housing caused a change in reports.",
      "The student ZIP data is from 2023; these reports span a different period and use neighborhood labels. Do not treat this as a matched cohort.",
      "RentSmart includes 311/ISD material. Adding raw feeds would double-count some observations; keep sources separate.",
      "Before comparing areas, check coverage, number of rental units, reporting patterns and the selected time window. Raw totals are not a fair ranking.",
    ],
  };
  return {
    fact,
    story: (stories[mode] || stories.Renter)[variant % 4],
    question:
      lens === "students"
        ? "Can a City partner confirm updated aggregate coverage and comparable boundaries?"
        : mode === "City staff"
          ? "Which status, registration and verified-repair fields could ISD share for a pilot?"
          : "Which unit was affected, what was repaired, and when was it verified?",
    basis:
      lens === "students"
        ? `Student Housing Trends 2023, Tables 7/11. ZIP table ${number(publicContext.student.geocodedTotal)}; City total ${number(publicContext.student.totalCity)}. No individual student data or record-level join.`
        : lens === "codes"
          ? `Citywide BPV snapshot ${lab.capturedAt.slice(0, 10)}. Source-recorded dates; code families use prefixes. No responsible-owner join or repair verification.`
          : `Source: RentSmart snapshot ${lab.capturedAt.slice(0, 10)}. ${peak ? `Peak recorded month for this type/year: ${peak.label}, ${number(peak.value)} rows.` : "No matched month."} No legal designation or repair outcome inferred.`,
  };
}
/**
 * @summary Scripted (not AI-generated) review text for one record, rotating three openings.
 * Syntax: `variant % 3` cycles the opening; a template literal inserts description and date.
 * Logic: restates what the source recorded and lists what it cannot establish (current state,
 *   responsibility), so the preview never judges the landlord.
 * Connection: RecordCard in src/components/RecordBrowser.tsx ("Another record scenario" button).
 */
export function recordReview(report: LabReport, variant: number) {
  const starts = [
    "You are about to book a tour.",
    "You have just arrived in Boston and this place looks promising.",
    "You are comparing this address with another option.",
  ];
  return `${starts[variant % 3]} The source recorded “${report.description}” on ${report.date.slice(0, 10)}. Before deciding, ask which unit it concerned and what action followed. This record does not establish whether the issue is present today or who was responsible.`;
}
