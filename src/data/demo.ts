import listings from "./listings-snapshot.json" with { type: "json" };
import { neighborhoodEvidence } from "./neighborhoodEvidence";
import brand from "./brand.json" with { type: "json" };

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
    url: string;
    postedAt: string;
    observedAt: string;
    longitude: number;
    latitude: number;
    sourceNeighborhood: string | null;
    availability: string;
    coordinateMethod: string;
  };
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

/** Syntax: a shared array is imported by each control and the text parser.
 * Logic: keep the available areas consistent, including empty-result areas.
 * Connection: Home, Explore and the preference dialog use the same choices. */
export const demoAreas = [
  "All areas",
  "Allston",
  "Brookline",
  "Fenway",
  "Brighton",
  "Back Bay",
  "Bay Village",
  "Beacon Hill",
  "Charlestown",
  "Chinatown",
  "Dorchester",
  "Downtown",
  "East Boston",
  "Harbor Islands",
  "Hyde Park",
  "Jamaica Plain",
  "Leather District",
  "Longwood",
  "Mattapan",
  "Mission Hill",
  "North End",
  "Roslindale",
  "Roxbury",
  "South Boston",
  "South Boston Waterfront",
  "South End",
  "West End",
  "West Roxbury",
];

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
export const getListingHomes = (): Home[] => listings.homes;
export const listingSnapshot = listings;
/**
 * @summary Commute text for a home card: "unknown" for real listings, labelled estimate for samples.
 * Syntax: arrow function with a ternary on `home.commute === null`.
 * Logic: never shows a routed time; sample minutes are marked "illustrative estimate".
 * Connection: used in src/screens.tsx (listing card, Property, Compare, Decision) and by
 *   downloadSummary() below.
 */
export const commuteLabel = (home: Home) =>
  home.commute === null
    ? "Commute unknown · routing not connected"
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
  const text = `${brand.name} — ${brand.tagline}\n${home.listing ? "MAPC September 2026 listing snapshot; current availability unknown" : "Frontend demo / illustrative home"}\n${home.title} — ${home.area}\n${money(home.rent)} / month; ${commuteLabel(home)}.\nCondition and management: unverified.\n\nPublic context: ${sourceNote}\n\nQuestions before signing:\n${questions.map((q) => "- " + q).join("\n")}\n\n${home.listing ? "Source: " + home.listing.url + " · observed " + home.listing.observedAt + ". Source link may have expired; availability unverified." : "No real listing, landlord assessment or payment."}\n`;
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
