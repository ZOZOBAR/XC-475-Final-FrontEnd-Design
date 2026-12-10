import { money } from "../data/demo";
import { evidenceMeta } from "../data/listingEvidence";
import { isdFor, isdWindow } from "../data/isdViolations";
import type { AreaBuilding, AreaIndex } from "./buildings";
import type { ColourMode } from "./nextConfig";

/**
 * @summary Every "Colour by" mode of the map: what it measures, where the number comes from,
 *   and how it becomes a colour and a legend (brief 16 B, extended in brief 17 C).
 * Syntax: `MODES` maps a mode id to a definition. A mode is one of three kinds: "steps" (a
 *   number, cut into five bins holding about the same number of buildings), "fixed" (a number
 *   cut at stated points, for "under / about / over" readings) or "category" (a word, one colour
 *   each). `value()` returns null when the data has nothing, and null is always drawn in the
 *   neutral "No data" colour and counted in the legend. Nothing is estimated.
 * Logic: one footprint can hold several City parcels. Counts are added up over them;
 *   distances take the nearest; words (type, condition) come from the first parcel, which
 *   buildAreaIndex puts first because it has the listed home or the most units.
 *   Modes considered and left out because the data is thin in Fenway: units in the building
 *   (a number for 4 in 10 parcels; apartment blocks only have a range), heating type and air
 *   conditioning (4 in 10), parking (1 in 4). "Walk to the T" and "walk to BU" are offered as
 *   straight-line distance, because routed walking minutes exist only for listed homes.
 * Connection: ColourBy.tsx (the control and legend) calls paintFor(); the same colours are the
 *   wall colour in both the MapLibre picture (feature state `tint`) and the three.js one.
 */
type Ctx = { ownerCounts: Map<string, number> };
type Base = { label: string; group: "Rent" | "City records" | "The building" | "Getting around"; what: string; source: () => string };
type Steps = Base & { kind: "steps"; ramp: string[]; value: (b: AreaBuilding, ctx: Ctx) => number | null; format: (n: number) => string };
type Fixed = Base & { kind: "fixed"; breaks: number[]; ramp: string[]; labels: string[]; value: (b: AreaBuilding, ctx: Ctx) => number | null };
type Category = Base & { kind: "category"; categories: { key: string; label: string; colour: string }[]; value: (b: AreaBuilding, ctx: Ctx) => string | null };
export type ModeDef = Steps | Fixed | Category;

export const noDataColour = "#CFCAC2";
// Single-hue ramps, light to dark, built around the brand's green, brick, brown and a quiet teal.
const GREEN = ["#DCEBDD", "#A9CDB0", "#6FAE83", "#3F8A5E", "#1F6B45"];
const BRICK = ["#F3E6DA", "#E8C4A6", "#D99A6C", "#B5583F", "#7A2E22"];
const BROWN = ["#F3E9DF", "#DCC7B5", "#B79B86", "#8A6B58", "#5B4336"];
const TEAL = ["#E3EEF0", "#B5D3D9", "#7FB1BC", "#4A8A99", "#1F5F70"];
const reversed = (ramp: string[]) => [...ramp].reverse();

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
const period = () => {
  const d = new Date(evidenceMeta.sources.listings.period + "-15T12:00:00Z");
  return Number.isNaN(d.getTime()) ? evidenceMeta.sources.listings.period : d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
};
const whole = (n: number) => String(Math.round(n));
const metres = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + " km" : Math.round(n) + " m");
/** Syntax: adds one RentSmart report type over a footprint's parcels. Logic: null when no parcel is joined. */
const reports = (b: AreaBuilding, types: string[]) =>
  b.parcels.length ? b.parcels.reduce((n, p) => n + types.reduce((m, t) => m + (p.building.records.rentsmart.byType?.[t] ?? 0), 0), 0) : null;
const nearest = (b: AreaBuilding, pick: (p: AreaBuilding["parcels"][number]) => number | null | undefined) => {
  const all = b.parcels.map(pick).filter((v): v is number => typeof v === "number");
  return all.length ? Math.min(...all) : null;
};
/** BU Charles River campus, the site's default destination (backend/data/destinations.json, OpenStreetMap). */
const BU: [number, number] = [-71.1032247, 42.3504215];
const straightLine = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 82_300, (a[1] - b[1]) * 111_200);
const RENTSMART = "Boston RentSmart, since December 2021. A report is not an open repair.";
const ASSESSMENT = "City of Boston property assessment, as NestQ loaded it in December 2026.";

export const MODES: Record<ColourMode, ModeDef> = {
  rent: {
    kind: "steps",
    group: "Rent",
    label: "Asking rent",
    what: "Middle asking rent of the homes listed in each building",
    source: () => "MAPC rental listings, " + period() + ". An ad may no longer be available.",
    ramp: GREEN,
    value: (b) => median(b.homes.map((h) => h.home.rent)),
    format: (n) => money(Math.round(n)),
  },
  rentVsFair: {
    kind: "fixed",
    group: "Rent",
    label: "Rent against HUD fair rent",
    what: "Asking rent compared with HUD's fair rent for the ZIP code and bedroom count",
    source: () => "MAPC rental listings, " + period() + ", against HUD Small Area Fair Market Rents. A benchmark for the ZIP code, not an appraisal of the home.",
    breaks: [-20, -5, 5, 20],
    ramp: ["#1F6B45", "#8FC3A0", "#EFE7DC", "#E0A27C", "#9C3F2C"],
    labels: ["20% or more under", "5 to 20% under", "Within 5%", "5 to 20% over", "More than 20% over"],
    value: (b) => {
      const m = median(b.homes.map((h) => h.evidence?.fairRent.deltaPct).filter((v): v is number => typeof v === "number"));
      return m === null ? null : Math.round(m);
    },
  },
  violations: {
    kind: "steps",
    group: "City records",
    label: "All City reports",
    what: "City violations and complaints on record for each building",
    source: () => RENTSMART,
    ramp: BRICK,
    value: (b) => (b.parcels.length ? b.parcels.reduce((n, p) => n + (p.building.records.rentsmart.total ?? 0), 0) : null),
    format: whole,
  },
  openCode: {
    kind: "steps",
    group: "City records",
    label: "Open building-code violations",
    what: "Building-code violations the City lists as still open",
    source: () => {
      const w = isdWindow();
      return "City of Boston Inspectional Services" + (w ? ", " + w.from + " to " + w.to : "") + ". Open means the City has not recorded it as closed.";
    },
    ramp: BRICK,
    value: (b) => {
      const rows = b.parcels.map((p) => isdFor(p.building.id)).filter((r) => r !== undefined);
      return rows.length ? rows.reduce((n, r) => n + r.open, 0) : null;
    },
    format: whole,
  },
  housing: {
    kind: "steps",
    group: "City records",
    label: "Housing violations and complaints",
    what: "Housing and building violations and housing complaints (heat, pests, repairs)",
    source: () => RENTSMART,
    ramp: BRICK,
    value: (b) => reports(b, ["housingViolations", "buildingViolations", "housingComplaints"]),
    format: whole,
  },
  tickets: {
    kind: "steps",
    group: "City records",
    label: "Trash and sidewalk tickets",
    what: "Code-enforcement tickets and sanitation requests (trash, sidewalks, snow)",
    source: () => RENTSMART,
    ramp: BROWN,
    value: (b) => reports(b, ["enforcementViolations", "sanitationRequests", "civicMaintenanceRequests"]),
    format: whole,
  },
  flag: {
    kind: "category",
    group: "City records",
    label: "Flagged: many violations",
    what: "Buildings with more violation records than 9 in 10 similar buildings",
    source: () => RENTSMART + " An observation, not a verdict.",
    categories: [
      { key: "flagged", label: "More than 9 in 10 similar buildings", colour: "#B5583F" },
      { key: "clear", label: "Not flagged", colour: "#DCEBDD" },
    ],
    value: (b) => (b.parcels.length ? (b.parcels.some((p) => p.building.flags.some((f) => f.type === "high_violation_rate")) ? "flagged" : "clear") : null),
  },
  type: {
    kind: "category",
    group: "The building",
    label: "Building type",
    what: "Building type from the City tax record",
    source: () => ASSESSMENT,
    categories: [
      { key: "Apartment building, 7+ units", label: "Apartments, 7 or more units", colour: "#1F6B45" },
      { key: "Apartments, 4-6 units", label: "Apartments, 4 to 6 units", colour: "#6FAE83" },
      { key: "Condominium building", label: "Condominiums", colour: "#4A8A99" },
      { key: "Residential + commercial", label: "Homes over shops", colour: "#8A6B58" },
      { key: "Three-family", label: "Three-family", colour: "#D99A6C" },
      { key: "Two-family", label: "Two-family", colour: "#E8C4A6" },
      { key: "Single-family", label: "Single-family", colour: "#F3E0B5" },
    ],
    value: (b) => b.parcels[0]?.building.buildingType.value ?? null,
  },
  condition: {
    kind: "category",
    group: "The building",
    label: "Assessor's condition rating",
    what: "The City assessor's rating of the building's condition",
    source: () => ASSESSMENT + " The assessor's rating for tax purposes, not an inspection of any one home.",
    categories: [
      { key: "Excellent", label: "Excellent", colour: "#1F6B45" },
      { key: "Very Good", label: "Very good", colour: "#6FAE83" },
      { key: "Good", label: "Good", colour: "#B9D8BE" },
      { key: "Average", label: "Average", colour: "#E6D9C8" },
      { key: "Fair", label: "Fair", colour: "#D99A6C" },
      { key: "Poor", label: "Poor", colour: "#9C3F2C" },
    ],
    value: (b) => b.parcels[0]?.building.condition.value ?? null,
  },
  year: {
    kind: "steps",
    group: "The building",
    label: "Year built",
    what: "Year built from the City tax record",
    source: () => ASSESSMENT + " Condominium placeholder years are left out.",
    ramp: reversed(BROWN),
    value: (b) => {
      const years = b.parcels.map((p) => p.building.yearBuilt.value).filter((y): y is number => typeof y === "number" && y > 1600);
      return years.length ? Math.min(...years) : null;
    },
    format: whole,
  },
  owner: {
    kind: "steps",
    group: "The building",
    label: "Owner's buildings in this area",
    what: "How many buildings on this map share the building's owner of record",
    source: () => ASSESSMENT + " An owner of record is not always who manages the building. Condominiums have no single owner.",
    ramp: TEAL,
    value: (b, ctx) => {
      const owner = b.parcels[0]?.building.ownerOfRecord.value;
      return owner ? (ctx.ownerCounts.get(owner) ?? null) : null;
    },
    format: whole,
  },
  tStop: {
    kind: "steps",
    group: "Getting around",
    label: "Distance to the nearest T stop",
    what: "Straight-line distance to the nearest T stop",
    source: () => "MBTA stops and the City parcel map. Straight line from the parcel centre, not a walking route.",
    ramp: reversed(TEAL),
    value: (b) => nearest(b, (p) => p.building.nearby.tStop.distM),
    format: metres,
  },
  bu: {
    kind: "steps",
    group: "Getting around",
    label: "Distance to BU",
    what: "Straight-line distance to the BU Charles River campus",
    source: () => "Measured on the map from the building to the campus point (OpenStreetMap). Straight line, not a walking route.",
    ramp: reversed(TEAL),
    value: (b) => Math.round(straightLine(b.anchor, BU) / 10) * 10,
    format: metres,
  },
  noise: {
    kind: "steps",
    group: "Getting around",
    label: "Noise reports nearby",
    what: "Noise reports to the City within 250 m of the building",
    source: () => "City of Boston 311 noise reports. A count of reports, not a sound measurement.",
    ramp: BRICK,
    value: (b) => {
      const all = b.parcels.map((p) => p.building.nearby.noiseReports.value).filter((v): v is number => typeof v === "number");
      return all.length ? Math.max(...all) : null;
    },
    format: whole,
  },
};

export type Paint = {
  mode: ColourMode;
  /** One legend row per colour in use, with how many buildings carry it. */
  rows: { label: string; colour: string; count: number }[];
  /** footprint id → wall colour; a building with no data is absent (drawn in noDataColour). */
  colours: Map<string, string>;
  withData: number;
  total: number;
};

/**
 * @summary The colours and legend of one mode for one area.
 * Syntax: quantile breaks = the values at 20, 40, 60 and 80 percent of the sorted list, with
 *   repeats removed (many buildings share 0), so every bin holds a comparable share.
 * Logic: 1) one value per building; 2) bins from the mode's kind; 3) a colour per building and a
 *   count per legend row. Whole-number bins are labeled so they do not overlap ("2 to 4").
 * Connection: ColourBy.tsx.
 */
export function paintFor(index: AreaIndex, mode: ColourMode): Paint {
  const def = MODES[mode];
  const ownerCounts = new Map<string, number>();
  for (const b of index.buildings.values()) {
    const owner = b.parcels[0]?.building.ownerOfRecord.value;
    if (owner) ownerCounts.set(owner, (ownerCounts.get(owner) ?? 0) + 1);
  }
  const ctx: Ctx = { ownerCounts };
  const colours = new Map<string, string>();
  const total = index.buildings.size;
  if (def.kind === "category") {
    const rows = def.categories.map((c) => ({ label: c.label, colour: c.colour, count: 0 }));
    for (const [id, b] of index.buildings) {
      const at = def.categories.findIndex((c) => c.key === def.value(b, ctx));
      if (at < 0) continue;
      rows[at].count++;
      colours.set(id, def.categories[at].colour);
    }
    return { mode, rows: rows.filter((r) => r.count > 0), colours, withData: colours.size, total };
  }
  const values = new Map<string, number>();
  for (const [id, b] of index.buildings) {
    const v = def.value(b, ctx);
    if (v !== null && Number.isFinite(v)) values.set(id, v);
  }
  const sorted = [...values.values()].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const breaks = def.kind === "fixed" ? def.breaks : [...new Set([at(0.2), at(0.4), at(0.6), at(0.8)])].filter((cut) => cut < (sorted.at(-1) ?? 0));
  // Fewer distinct breaks than four: spread the bins over the ramp so both ends are still used.
  const step = breaks.length ? (def.ramp.length - 1) / breaks.length : 0;
  const colourOf = (bin: number) => def.ramp[Math.round(bin * step)];
  const binOf = (v: number) => {
    let bin = 0;
    while (bin < breaks.length && v > breaks[bin]) bin++;
    return bin;
  };
  const rows = [...breaks, null].map((cut, i) => {
    if (def.kind === "fixed") return { label: def.labels[i], colour: colourOf(i), count: 0 };
    const low = i === 0 ? null : breaks[i - 1];
    const from = low === null ? null : low + 1;
    const label =
      cut === null
        ? low === null ? "All buildings" : low === 0 ? "1 or more" : "Over " + def.format(low)
        : from === null ? (cut === 0 ? "None" : "Up to " + def.format(cut))
        : from >= cut ? def.format(cut)
        : def.format(from) + " to " + def.format(cut);
    return { label, colour: colourOf(i), count: 0 };
  });
  for (const [id, v] of values) {
    const bin = binOf(v);
    rows[bin].count++;
    colours.set(id, rows[bin].colour);
  }
  return { mode, rows: rows.filter((r) => r.count > 0), colours, withData: values.size, total };
}
