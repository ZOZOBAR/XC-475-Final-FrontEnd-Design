import listings from "./listings-snapshot.json" with { type: "json" };
import quality from "./listing-quality.json" with { type: "json" };
import { neighborhoodEvidence } from "./neighborhoodEvidence";
import brand from "./brand.json" with { type: "json" };
import { evidenceFor, type ListingEvidence } from "./listingEvidence";
import { pilotAreas, interfaceAreaNames, isInterfaceArea } from "./pilotAreas";

/** Syntax: `type` describes object shapes; `export` shares them with other files.
 * Logic: one contract keeps screens independent of where records come from.
 * Connection: replace getDemoHomes with a validated API adapter later. */
export type Home = {
  id: string;
  title: string;
  area: string;
  rent: number;
  beds: number;
  baths: number | null;
  commute: number | null;
  x: number;
  y: number;
  transit: string;
  heating: boolean | null;
  listing?: {
    // Syntax: null when MAPC recorded no public ad link (broker/MLS rows). Logic: never a made-up
    // link. Connection: screens.tsx hides the "Source post" link then; scripts/import-listings.mjs.
    url: string | null;
    hasPublicLink?: boolean;
    zip?: string | null;
    yearBuilt?: number | null;
    landUse?: string | null;
    parlocId?: string | null;
    postedAt: string;
    observedAt: string;
    longitude: number;
    latitude: number;
    sourceNeighborhood: string | null;
    availability: string;
    coordinateMethod: string;
  };
  /** Per-listing evidence (price benchmarks, scores, nearby, approximate records, flags).
   * Syntax: optional, so sample homes and older API payloads still type-check without it.
   * Logic: present only for MAPC listings that scripts/refresh-listing-evidence.mjs covered.
   * Connection: attachEvidence() below; rendered by src/components/ListingEvidence.tsx. */
  evidence?: ListingEvidence;
};
export type Preferences = {
  budget: number;
  commute: number;
  area: string;
  quiet: boolean;
  beds: number;
  moveIn: string;
};
export type Roommate = {
  id: string;
  name: string;
  initials: string;
  routine: string;
  tags: string[];
};

/** Syntax: a shared array is imported by each control and the text parser; the spread copies the
 *   five names from pilotAreas.ts.
 * Logic: every area picker offers "All areas" plus the five interface areas, never Brookline or
 *   another Boston area (brief 11). The listing data itself stays citywide.
 * Connection: Explore filters, the preference dialog and parsePreferences(); the list lives in
 *   src/data/pilotAreas.ts (interfaceAreas). */
export const demoAreas = ["All areas", ...interfaceAreaNames];

export const defaultPreferences: Preferences = {
  budget: 3000,
  commute: 25,
  area: "All areas",
  quiet: true,
  beds: 0,
  moveIn: "",
};

// Syntax: an array contains typed objects. Logic: all values are fictional.
// Connection: no screen owns a second copy of these facts.
const homes: Home[] = [
  {
    id: "024",
    title: "Commonwealth Ave",
    area: "Allston",
    rent: 2850,
    beds: 2,
    baths: 1,
    commute: 12,
    x: 54.3,
    y: 38.3,
    transit: "Green Line",
    heating: true,
  },
  {
    id: "018",
    title: "Beacon St",
    area: "Brookline",
    rent: 2650,
    beds: 2,
    baths: 1,
    commute: 21,
    x: 38.7,
    y: 50,
    transit: "Green Line",
    heating: false,
  },
  {
    id: "021",
    title: "Brighton Ave",
    area: "Allston",
    rent: 2400,
    beds: 1,
    baths: 1,
    commute: 24,
    x: 20.5,
    y: 31.7,
    transit: "Green Line",
    heating: false,
  },
  {
    id: "031",
    title: "Park Dr",
    area: "Fenway",
    rent: 2950,
    beds: 1,
    baths: 1,
    commute: 15,
    x: 65.7,
    y: 24.2,
    transit: "Green Line",
    heating: true,
  },
  {
    id: "026",
    title: "St Paul St",
    area: "Brookline",
    rent: 2750,
    beds: 2,
    baths: 1,
    commute: 19,
    x: 85.5,
    y: 52.5,
    transit: "Green Line",
    heating: false,
  },
];
export const roommates: Roommate[] = [
  {
    id: "maya",
    name: "Maya",
    initials: "MY",
    routine: "BU graduate student · quieter evenings",
    tags: ["Non-smoker", "Early classes", "Shared cleaning"],
  },
  {
    id: "leo",
    name: "Leo",
    initials: "LE",
    routine: "BU student · social evenings",
    tags: ["Non-smoker", "Late study", "Shared cooking"],
  },
];
export const getDemoHomes = (): Home[] => homes;
/**
 * @summary Adds a listing's evidence object to a Home, matched by id.
 * Syntax: spread copies the home; `evidenceFor()` returns undefined when there is no match.
 * Logic: only real MAPC listings (`home.listing`) get evidence; sample EXAMPLE homes and unknown
 *   ids come back unchanged, so nothing is attached by guesswork.
 * Connection: getListingHomes() below and App.tsx (homes fetched from /api/listings).
 */
export function attachEvidence(home: Home): Home {
  const evidence = home.listing ? evidenceFor(home.id) : undefined;
  return evidence ? { ...home, evidence } : home;
}
/**
 * @summary Every MAPC listing the site shows (those that pass the quality rules), and the small starter set.
 * Syntax: `as Home[]` narrows the JSON's inferred literal types; a Map counts rows per
 *   "area|beds" bucket while keeping snapshot order (newest first).
 * Logic: Explore holds and filters getAllListingHomes() (every listing) and pages the cards it
 *   draws, so a filter such as "Allston, up to $2,000" finds all 61 matches. starterHomes() /
 *   getListingHomes() (up to four newest per bedroom count in the four pilot areas, the same rule
 *   as `/api/listings?sample=4`) are kept for callers that want a small balanced set; Explore no
 *   longer uses them because they hid most matches. Evidence is attached by App.tsx once the
 *   lazy card evidence has loaded (attachEvidence is a no-op before that).
 * Connection: App.tsx initial state; Explore in src/screens.tsx; backend/api.mjs.
 */
/**
 * @summary The display rules for listings and their counts.
 * Syntax: a typed view of src/data/listing-quality.json; `hidden` maps a listing id to the one
 *   rule that holds it back.
 * Logic: the site shows only listings with a confirmed building, its key details, a plausible rent
 *   and no newer duplicate (1,220 of 2,492). The others stay in the snapshot.
 * Connection: written by scripts/mark-listing-quality.mjs; used by getAllListingHomes() below,
 *   the Explore banner in src/screens.tsx and /api/listings in backend/api.mjs.
 */
export const listingQuality = quality as unknown as {
  capturedAt: string;
  rules: Record<string, string>;
  counts: { total: number; shown: number } & Record<string, number>;
  hidden: Record<string, string>;
};
/**
 * @summary A Zillow rental search for the exact building a listing was matched to, or null.
 * Syntax: optional chaining reads the matched address and ZIP from the evidence; the address is
 *   URL-encoded into Zillow's public "for_rent" search path.
 * Logic: only a confirmed building gets a link, built from its City-record address and ZIP (the
 *   same form scripts/refresh-listing-evidence.mjs writes as outboundUrl). It opens Zillow's
 *   search for that address; NestQ cannot confirm what Zillow shows there.
 * Connection: listing cards in src/screens.tsx and the listing page in ListingEvidence.tsx.
 */
export function buildingZillowUrl(evidence: ListingEvidence | undefined): string | null {
  const address = evidence?.parcel.match === "verified" ? evidence.nearestParcel.address?.value : null;
  if (!address) return null;
  const zip = evidence?.fairRent.zip ?? "";
  return "https://www.zillow.com/homes/for_rent/" + encodeURIComponent((address + ", Boston, MA " + zip).trim()) + "/";
}
export const getAllListingHomes = (): Home[] =>
  (listings.homes as Home[]).filter((h) => !listingQuality.hidden[h.id]).map(attachEvidence);
/**
 * @summary The listings the interface shows: quality-rule listings in the five offered areas.
 * Syntax: one more `.filter` over getAllListingHomes().
 * Logic: Dhruv's quality rule decides which ads are shown (1,220 citywide); the five-area decision
 *   narrows what the interface offers (640). Nothing is removed from the snapshot, the evidence
 *   files or /api/listings.
 * Connection: App.tsx initial home list and the default Compare pair; AreaRightNow rent card.
 */
export const getInterfaceHomes = (): Home[] => getAllListingHomes().filter((h) => isInterfaceArea(h.area));
export function starterHomes(all: Home[], perBucket = 4): Home[] {
  const seen = new Map<string, number>();
  const out: Home[] = [];
  for (const area of pilotAreas)
    for (const h of all) {
      if (h.area !== area.name) continue;
      const key = area.id + "|" + h.beds;
      const n = seen.get(key) ?? 0;
      if (n < perBucket) {
        seen.set(key, n + 1);
        out.push(h);
      }
    }
  return out;
}
export const getListingHomes = (): Home[] => starterHomes(getAllListingHomes());
export const listingSnapshot = listings;
/**
 * @summary "Real Sept 2026 listings": the one-line statement that the homes are real (brief 14 §B4).
 * Syntax: `period` in the listing manifest is "YYYY-MM"; split it and look the month up in a list.
 * Logic: the month and year come from the manifest (src/data/listings-snapshot.json), not from
 *   typed text, so a refreshed snapshot changes the line by itself. If the period is missing or
 *   malformed the line drops the date instead of guessing one.
 * Connection: the Explore count cards (ExplorePage.tsx and ServiceSummary in HomeStory.tsx);
 *   `listingsSource` is the manifest's source name, shown as the line's tooltip.
 */
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];
const periodParts = /^(\d{4})-(\d{2})$/.exec(String(listings.period ?? ""));
const periodMonth = periodParts ? monthNames[Number(periodParts[2]) - 1] : undefined;
export const realListingsLine = periodParts && periodMonth ? "Real " + periodMonth + " " + periodParts[1] + " listings" : "Real listings";
export const listingsSource = String(listings.source ?? "");
/**
 * @summary Commute text for a home card: "unknown" for real listings, labelled estimate for samples.
 * Syntax: arrow function with a ternary on `home.commute === null`.
 * Logic: never shows a routed time; sample minutes are marked "illustrative estimate".
 * Connection: used in src/screens.tsx (listing card, Property, Compare, Decision) and by
 *   downloadSummary() below.
 */
export const commuteLabel = (home: Home) =>
  home.commute === null
    ? "Travel time not available yet"
    : home.commute + " min → BU · illustrative estimate";
/**
 * @summary Formats a number as whole US dollars ("$2,450").
 * Syntax: `Intl.NumberFormat` with `style: "currency"` and `maximumFractionDigits: 0`.
 * Logic: one formatter so every rent and budget reads the same.
 * Connection: screens.tsx, GeographyMap, CityMap, NeighborhoodBackend and NeighborhoodForYou.
 */
/**
 * @summary Bedroom count in words: 0 is "Studio", never "0 beds".
 * Syntax: nested ternary on a number; template literal for the plural.
 * Logic: a studio has no separate bedroom, so the record's 0 is shown as the word people use.
 * Connection: listing card, Property, Decision (src/screens.tsx) and both map previews.
 */
export const bedsLabel = (beds: number) =>
  beds === 0 ? "Studio" : beds === 1 ? "1 bed" : `${beds} beds`;
/**
 * @summary Picks `count` homes from different areas so a default row does not look like duplicates.
 * Syntax: generic over anything with an `area`; a Set remembers the areas already taken.
 * Logic: first pass takes the first home of each new area, in list order; if there are fewer areas
 *   than `count`, the remaining slots are filled in list order. Nothing is invented or re-ranked:
 *   it only chooses which existing records are shown first.
 * Connection: Landing "Homes worth exploring" (src/screens.tsx) and the default Compare pair
 *   (src/App.tsx) for listing records. Sample homes keep their original order.
 */
export const variedHomes = <T extends { area: string }>(homes: T[], count: number): T[] => {
  const seen = new Set<string>();
  const picked = homes.filter((h) => !seen.has(h.area) && seen.add(h.area)).slice(0, count);
  return picked.concat(homes.filter((h) => !picked.includes(h)).slice(0, count - picked.length));
};
export const money = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);

/** Syntax: `filter` retains items for which the expression is true.
 * Logic: only numeric/area preferences filter. Quietness is unknown, not guessed.
 * Connection: the same result drives map markers and the result count. */
export function filterHomes(all: Home[], preferences: Preferences) {
  return all.filter(
    (home) =>
      home.rent <= preferences.budget &&
      (home.commute === null || home.commute <= preferences.commute) &&
      home.beds >= preferences.beds &&
      (preferences.area === "All areas" || home.area === preferences.area),
  );
}

/**
 * @summary Names the filters that are hiding homes, and the full total, for the count label.
 * Syntax: each filter is tried alone with `some`; the result is `{ total, filters }` where
 *   `filters` is a list of short phrases in a fixed order (area, budget, bedrooms, commute).
 * Logic: a filter is "narrowing" only if it removes at least one home by itself, using the
 *   same comparisons as filterHomes() above. A budget above every rent, "any size" and
 *   "All areas" hide nothing and are not named. The commute limit is named only if it hides a
 *   home; today no listing has a commute value and a missing value passes, so it never is.
 * Connection: countTitle() below; the Explore status card (src/pages/ExplorePage.tsx) and the
 *   survey summary (ServiceSummary in src/HomeStory.tsx).
 */
export function narrowing(all: Home[], preferences: Preferences) {
  const filters: string[] = [];
  if (preferences.area !== "All areas" && all.some((h) => h.area !== preferences.area)) filters.push(preferences.area);
  if (all.some((h) => h.rent > preferences.budget)) filters.push("up to $" + preferences.budget.toLocaleString("en-US"));
  if (all.some((h) => h.beds < preferences.beds)) filters.push(preferences.beds + (preferences.beds === 1 ? "+ bedroom" : "+ bedrooms"));
  if (all.some((h) => h.commute !== null && h.commute > preferences.commute)) filters.push("within " + preferences.commute + " min");
  return { total: all.length, filters };
}
/**
 * @summary The words after the count: " of 640 homes · up to $3,000", or " homes in five areas".
 * Syntax: returns the text that follows the number, so a caller can animate the number itself.
 * Logic: when a filter hides homes the label gives the full total and names each such filter;
 *   with nothing hidden it is the plain total.
 * Connection: narrowing() above; both count cards put the shown count in front of this.
 */
export function countTail(all: Home[], preferences: Preferences) {
  const { total, filters } = narrowing(all, preferences);
  return filters.length ? " of " + total.toLocaleString("en-US") + " homes · " + filters.join(" · ") : " homes in five areas";
}

/** Syntax: regex `match` returns captured text; `??` supplies a fallback.
 * Logic: this small demo understands explicit dollars/minutes and named areas.
 * Connection: editable fields remain the truth; this is NOT a live AI call. */
export function parsePreferences(
  sentence: string,
  current: Preferences,
): Preferences {
  const budget = sentence.match(/\$\s*([\d,]+)/)?.[1];
  const commute = sentence.match(/(\d+)\s*(?:min|minute)/i)?.[1];
  const area = demoAreas
    .filter((name) => name !== "All areas")
    .find((name) => sentence.toLowerCase().includes(name.toLowerCase()));
  return {
    ...current,
    budget: budget ? Number(budget.replaceAll(",", "")) : current.budget,
    commute: commute ? Number(commute) : current.commute,
    area: area ?? current.area,
    quiet: /quiet|calm/i.test(sentence)
      ? true
      : /social|lively/i.test(sentence)
        ? false
        : current.quiet,
  };
}

/** Syntax: Blob turns text into a downloadable file; URL supplies a temporary link.
 * Logic: export only this fictional home's facts/questions, then release the URL.
 * Connection: Decision Check works without a backend or real booking. */
export function downloadSummary(home: Home, questions: string[]) {
  const context = neighborhoodEvidence(home.area);
  const sourceNote = context
    ? `${home.area}: ${context.total.toLocaleString("en-US")} RentSmart source rows, 2026 (partial), snapshot ${context.captured}. Area only, not matched to this home. https://data.boston.gov/dataset/rentsmart`
    : `${home.area}: not covered by this bounded Boston neighborhood extract. Unknown does not mean problem-free.`;
  const text = `${brand.name} — ${brand.tagline}\n${home.listing ? "MAPC September 2026 listing snapshot; current availability unknown" : "Frontend demo / illustrative home"}\n${home.title} — ${home.area}\n${money(home.rent)} / month; ${commuteLabel(home)}.\nCondition and management: unverified.\n\nPublic context: ${sourceNote}\n\nQuestions before signing:\n${questions.map((q) => "- " + q).join("\n")}\n\n${home.listing ? "Source: " + (home.listing.url ?? "no public link recorded") + " · observed " + home.listing.observedAt + ". Source link may have expired; availability unverified." : "No real listing, landlord assessment or payment."}\n`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${brand.name}-demo-${home.id}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const landlordQuestions = [
  "How quickly are maintenance requests usually handled?",
  "Which utilities are included in the monthly rent?",
  "Can I review the lease and building information before paying?",
];
