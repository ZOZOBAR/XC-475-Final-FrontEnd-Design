import { plainDates, type Review } from "../../backend/persona.mjs";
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
