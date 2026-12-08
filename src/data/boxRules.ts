import { plainDates, tourQuestions, type Persona, type Review } from "../../backend/persona.mjs";
import type { Home } from "./demo";
import type { ListingEvidence } from "./listingEvidence";

/**
 * @summary The review box's points written by rules, from the records alone (brief 13).
 * Syntax: returns 2 to 4 short strings. `?.` stops at a missing field; `toLocaleString`
 *   writes 2350 as "2,350".
 * Logic: the box must show something at once, before the AI answer arrives, and when AI is off,
 *   capped or its answer failed a check. Each point is one line built from one record, with no
 *   guess: what the visitor's wants add up to (when they said anything), the rent and size, the
 *   nearest T stop, what the building match is, and the most useful unknown. Missing data is
 *   skipped, never filled in. "Approximate" stays on an approximate match.
 * Connection: src/components/ListingReviewCard.tsx; review.fits from backend/persona.mjs
 *   reviewListing(); evidence from src/data/useListingEvidence.ts.
 */
export function reviewPoints(review: Review, ev: ListingEvidence): string[] {
  const points: string[] = [];
  const said = review.fits.length;
  if (said) {
    const yes = review.fits.filter((f) => f.verdict === "match").length;
    points.push(`Matches ${yes} of the ${said} thing${said === 1 ? "" : "s"} you told NestQ`);
  }
  if (typeof ev.rent === "number") {
    const size = ev.beds === 0 ? "studio" : typeof ev.beds === "number" ? ev.beds + " bed" : null;
    points.push(["$" + ev.rent.toLocaleString("en-US") + " a month", size, "advertised " + plainDates(ev.observedDate).replace(/^in /, "")].filter(Boolean).join(" · "));
  }
  const t = ev.nearby?.tStop;
  if (t?.name && t.walkMin != null) points.push(`${t.name} T stop, ${t.walkMin}-minute walk`);
  const reports = ev.records?.rentsmart?.total;
  if (ev.parcel?.match === "verified") points.push(reports ? `Building matched to City records: ${reports} reports on file` : "Building matched to City records");
  else if (ev.parcel?.match === "approximate") points.push("Building match is approximate, so its records may be a neighbour's");
  else points.push("No building matched: ask for the exact address");
  if (points.length < 4) points.push("Not known: heating, bathrooms, fees, availability");
  return points.slice(0, 4);
}

/** Syntax: "$2,350". Logic: the one money format the boxes use. Connection: the helpers below. */
const usd = (n: number) => "$" + n.toLocaleString("en-US");
const bedText = (b: number) => (b === 0 ? "studio" : b + " bed");

/**
 * @summary The tour box's first points: three questions from the listing's own records (PR 3).
 * Syntax: tourQuestions() is shared with the server (backend/persona.mjs). Logic: open
 *   building-code violations lead; then address, availability and move-in costs, past
 *   violations, who manages. Connection: PropertyPage.tsx "Before you tour, ask".
 */
export const tourPoints = (ev: ListingEvidence, openViolations: number) => tourQuestions(ev, openViolations);

/**
 * @summary The Compare box's first points, from the compared homes alone (PR 3).
 * Syntax: plain array work over the Home objects the page already has.
 * Logic: the lowest rent and which home has it, the bedroom counts, then what is unknown for
 *   every home (the same list the page's "What we can't confirm yet" fold gives). Nothing is
 *   added up or averaged. Connection: ComparePage.tsx; replaced by Claude's points when ready.
 */
export function comparePoints(homes: Home[]): string[] {
  const low = homes.reduce((a, b) => (b.rent < a.rent ? b : a));
  const beds = [...new Set(homes.map((h) => h.beds))];
  return [
    `Lowest asking rent: ${low.title}, ${usd(low.rent)} a month`,
    beds.length === 1 ? `${homes.length === 2 ? "Both" : "All " + homes.length} are ${beds[0] === 0 ? "studios" : bedText(beds[0])}` : homes.map((h) => bedText(h.beds)).join(" vs "),
    "Not known for any: availability, heating, bathrooms, fees",
  ];
}

/**
 * @summary The Neighborhoods box's first points, from the page's own notes and listings (PR 3).
 * Syntax: `homes` is every listing the site shows in the five areas (getInterfaceHomes()).
 * Logic: brief 13's three points, in order: 1) the area in general (the guide's first "good
 *   fit" note); 2) how it fits this visitor: the areas they picked, else the first "think twice"
 *   note; 3) how many homes NestQ shows there and their rents, filtered by the visitor's budget
 *   and bedrooms when they gave them. Rents are the lowest and highest asking rents, as listed.
 * Connection: NeighborhoodsPage.tsx; the server counts the same listings (areaHomes() in
 *   backend/ai-boxes.mjs), so Claude's third point and this one agree.
 */
export function areaPoints(area: string, love: string[], think: string[], homes: Home[], persona: Persona): string[] {
  const here = homes.filter((h) => h.area === area && (persona.beds === null || h.beds === persona.beds) && (!persona.budget || h.rent <= persona.budget));
  const filtered = persona.beds !== null || !!persona.budget;
  const rents = here.map((h) => h.rent).sort((a, b) => a - b);
  const fit = persona.areas.length ? (persona.areas.includes(area) ? `${area} is one of the areas you picked` : `You picked ${persona.areas.join(" or ")}, not ${area}`) : think[0] ? "Think twice if " + think[0].charAt(0).toLowerCase() + think[0].slice(1) : null;
  return [
    love[0] ? "Good fit if " + love[0].charAt(0).toLowerCase() + love[0].slice(1) : null,
    fit,
    rents.length ? `${here.length} home${here.length === 1 ? "" : "s"}${filtered ? " that fit your search" : ""} here, ${usd(rents[0])} to ${usd(rents.at(-1)!)} a month` : `No homes${filtered ? " that fit your search" : ""} shown here right now`,
  ].filter((p): p is string => !!p);
}
