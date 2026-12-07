import { rentHistogram, rentPeers, type RentHistogram } from "../../backend/home-charts.mjs";
import { listingQuality, listingSnapshot, type Home } from "./demo";
import type { ListingEvidence } from "./listingEvidence";

/**
 * @summary Joins the graph maths (backend/home-charts.mjs) to the data the site already ships.
 * Syntax: small functions; `listingSnapshot.homes` is the bundled MAPC snapshot (2,492 ads) and
 *   `listingQuality.hidden` says which ads are not shown and why.
 * Logic: the "Price check" graph compares one home with every ad of the same size in the same
 *   neighborhood. Repeated ads and implausible rents are left out; ads whose building could not
 *   be confirmed still count, because their asking rent is real. HUD's fair-market rent comes
 *   from the home's evidence and is null when HUD has no figure for that ZIP and size.
 * Connection: PriceCheckCard in src/components/HomeCharts.tsx; rules in backend/home-charts.mjs;
 *   data from scripts/import-listings.mjs and scripts/mark-listing-quality.mjs.
 */
type SnapshotHome = { id: string; area: string; beds: number; rent: number };
const snapshotHomes = listingSnapshot.homes as SnapshotHome[];

/** How many comparable ads there are for a home (used for the "too few" sentence). */
export const rentPeerCount = (home: Home): number => rentPeers(snapshotHomes, listingQuality.hidden, home).length;

/** The rent bands and reference rents for one home, or null when there are too few ads. */
export function priceCheck(home: Home, evidence: ListingEvidence | undefined): RentHistogram | null {
  if (!home.listing) return null;
  return rentHistogram(rentPeers(snapshotHomes, listingQuality.hidden, home), home.rent, evidence?.fairRent.hudSafmr ?? null);
}

/** "studio", "1-bedroom", "2-bedroom": the size word used in graph sentences. */
export const sizeWord = (beds: number) => (beds === 0 ? "studio" : beds + "-bedroom");
