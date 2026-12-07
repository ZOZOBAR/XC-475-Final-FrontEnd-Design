/**
 * @summary The numbers behind the graphs on a listing page and on Compare. No drawing here.
 * Syntax: plain functions on plain arrays and objects (no imports), so the same file runs in
 *   Node tests and in the browser bundle; types for TypeScript are in home-charts.d.mts.
 * Logic: every value a graph shows is counted from data the site already ships: the MAPC
 *   listing snapshot (asking rents), HUD's fair-market rent for the ZIP, the routed walk and bike
 *   minutes, and the 1-10 scores written by scripts/refresh-listing-evidence.mjs. Nothing is
 *   estimated, smoothed or filled in: a missing number stays missing and the graph says so.
 * Connection: src/components/HomeCharts.tsx draws these; backend/home-charts.test.mjs checks
 *   them. Method notes: docs/data-review.md "Graphs on listing pages and Compare".
 */

/** Listings hidden for these two reasons are also left out of rent graphs: a repeated ad would be
 *  counted twice, and a rent under 40% of HUD's benchmark is treated as a typing error or a room.
 *  Ads hidden only because their building could not be confirmed still count: the asking rent in
 *  the ad is real even when the building is not known. */
export const RENT_PEER_EXCLUDED = ["duplicate", "rent_implausible"];
/** Fewer comparable ads than this and no rent graph is drawn (too few to show a spread). */
export const MIN_RENT_PEERS = 8;

/**
 * Syntax: sorts a copy; for an even count the two middle values are averaged and rounded, the
 *   same rule as median() in scripts/refresh-listing-evidence.mjs.
 * Logic: the "middle rent": half the ads ask less, half ask more.
 */
export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
}

/**
 * @summary Asking rents of ads comparable to one home: same neighborhood, same bedroom count.
 * Syntax: `homes` is the listing snapshot's array; `hidden` maps a listing id to the reason it
 *   is not shown (src/data/listing-quality.json). Returns a sorted array of numbers.
 * Logic: the home itself is included (it is one of the ads). Duplicates and implausible rents
 *   are left out; see RENT_PEER_EXCLUDED.
 * Connection: rentHistogram() below; src/data/homeCharts.ts passes the bundled snapshot.
 */
export function rentPeers(homes, hidden, home) {
  return homes
    .filter((h) => h.area === home.area && h.beds === home.beds && Number.isFinite(h.rent))
    .filter((h) => h.id === home.id || !RENT_PEER_EXCLUDED.includes(hidden[h.id]))
    .map((h) => h.rent)
    .sort((a, b) => a - b);
}

/** Syntax: value at a share `p` (0..1) of a sorted array, nearest rank. Logic: used to keep one
 *  very cheap or very expensive ad from stretching the whole axis. */
const quantile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];

/**
 * @summary Rent bands for the "Price check" graph, plus the three reference rents.
 * Syntax: returns null when there are too few ads; otherwise
 *   { bins: [{ from, to, count, home, label }], lo, hi, step, n, median, rent, hud, below, above }.
 *   `lo`/`hi` are the left and right ends of the axis in dollars; `home` marks the band that
 *   holds this home's rent; `below`/`above` count the ads asking less / more than this home.
 * Logic: the axis runs from about the 5th to the 95th percentile of the ads, widened so that
 *   this home, the middle rent and HUD's figure (when it is within reach) are always on it.
 *   The step is the smallest of $100, $200, $250, $500, $1,000 that gives at most 12 bands.
 *   Ads beyond either end are counted in the first or last band, whose label then reads
 *   "under $X" or "$X or more", so no ad is dropped from the picture.
 * Connection: PriceCheckCard in src/components/HomeCharts.tsx.
 */
export function rentHistogram(peers, rent, hud = null) {
  if (!Array.isArray(peers) || peers.length < MIN_RENT_PEERS || !Number.isFinite(rent)) return null;
  const sorted = [...peers].sort((a, b) => a - b);
  const mid = median(sorted);
  const marks = [rent, mid];
  // HUD's figure joins the axis only when it is not far outside the ads (within 25% of the range).
  const p05 = quantile(sorted, 0.05), p95 = quantile(sorted, 0.95);
  const reach = Math.max(200, (p95 - p05) * 0.25);
  const hudOnAxis = Number.isFinite(hud) && hud >= p05 - reach && hud <= p95 + reach;
  if (hudOnAxis) marks.push(hud);
  const rawLo = Math.min(p05, ...marks), rawHi = Math.max(p95, ...marks);
  const step = [100, 200, 250, 500, 1000].find((s) => Math.ceil((rawHi + 1) / s) - Math.floor(rawLo / s) <= 12) ?? 2000;
  const lo = Math.floor(rawLo / step) * step;
  const hi = Math.max(lo + step, Math.ceil((rawHi + 1) / step) * step);
  const count = Math.round((hi - lo) / step);
  const dollars = (v) => "$" + v.toLocaleString("en-US");
  const bins = Array.from({ length: count }, (_, i) => ({ from: lo + i * step, to: lo + (i + 1) * step, count: 0, home: false, label: "" }));
  const at = (v) => Math.min(count - 1, Math.max(0, Math.floor((v - lo) / step)));
  for (const v of sorted) bins[at(v)].count++;
  bins[at(rent)].home = true;
  const under = sorted[0] < lo, over = sorted[sorted.length - 1] >= hi;
  bins.forEach((b, i) => {
    b.label =
      i === 0 && under ? "under " + dollars(b.to)
      : i === count - 1 && over ? dollars(b.from) + " or more"
      : dollars(b.from) + " to " + dollars(b.to - 1);
  });
  return {
    bins, lo, hi, step, n: sorted.length, median: mid, rent,
    hud: Number.isFinite(hud) ? hud : null,
    hudOnAxis,
    below: sorted.filter((v) => v < rent).length,
    above: sorted.filter((v) => v > rent).length,
  };
}

/** Where a dollar value sits on the histogram's axis, 0..100 (clamped to the ends). */
export const axisPercent = (hist, value) => Math.min(100, Math.max(0, ((value - hist.lo) / (hist.hi - hist.lo)) * 100));

/**
 * @summary One plain sentence for the top of the "Price check" card.
 * Syntax: returns { lead, rest }: `lead` is set in bold by the card.
 * Logic: compares the asking rent with the middle rent of the comparable ads. A gap under $25
 *   reads "About the middle rent" (ads are usually priced in $25 or $50 steps).
 */
export function priceSentence(hist, kind, area) {
  const gap = hist.rent - hist.median;
  const group = hist.n + " " + kind + " ads in " + area;
  if (Math.abs(gap) < 25) return { lead: "About the middle rent", rest: " for " + group + "." };
  return { lead: "$" + Math.abs(gap).toLocaleString("en-US") + (gap < 0 ? " below" : " above"), rest: " the middle rent for " + group + "." };
}

/** Short names for the seven destinations (ids from scripts/import-commute-destinations.mjs). */
export const DESTINATION_LABELS = {
  "bu-charles-river": "BU Charles River",
  "bu-medical": "BU Medical",
  northeastern: "Northeastern",
  "longwood-medical": "Longwood Medical",
  "downtown-crossing": "Downtown Crossing",
  "harvard-square": "Harvard Square",
  mit: "MIT",
};

/**
 * @summary Rows for the "Getting there" graph: minutes on foot and by bike to each destination.
 * Syntax: `destinations` is evidence.commute.destinations; returns
 *   { rows: [{ id, label, walkMin, bikeMin, walkMiles, bikeMiles }], maxMin } sorted by walk time.
 * Logic: only destinations with a routed walk are listed; a missing bike time stays null. The
 *   bars for both modes share one scale (the longest walk), so a bike bar is honestly shorter.
 *   Distances are the routed distance in miles, one decimal.
 * Connection: TravelTimesCard in src/components/HomeCharts.tsx.
 */
export function travelRows(destinations) {
  const miles = (m) => (Number.isFinite(m) ? Math.round((m / 1609.344) * 10) / 10 : null);
  const rows = Object.entries(destinations ?? {})
    .filter(([, d]) => d && d.walk && Number.isFinite(d.walk.min))
    .map(([id, d]) => ({
      id,
      label: DESTINATION_LABELS[id] ?? d.name,
      walkMin: d.walk.min,
      bikeMin: d.bike && Number.isFinite(d.bike.min) ? d.bike.min : null,
      walkMiles: miles(d.walk.distM),
      bikeMiles: d.bike ? miles(d.bike.distM) : null,
    }))
    .sort((a, b) => a.walkMin - b.walkMin);
  return { rows, maxMin: Math.max(1, ...rows.map((r) => r.walkMin)) };
}

/** The five home-level scores, in the order the listing page lists them. Safety is left out on
 *  purpose: it is one rank for a whole neighborhood, not a fact about a home. */
export const SCORE_ROWS = [
  { key: "priceAreaBenchmark", label: "Price", note: "against same-size ads in the area" },
  { key: "maintenance", label: "Building upkeep", note: "fewer violation records than similar buildings" },
  { key: "dailyLife", label: "Daily life", note: "cafes and shops within half a mile" },
  { key: "commute", label: "Walk to BU", note: "routed walk to BU Charles River" },
  { key: "quiet", label: "Quiet", note: "an estimate from road type and noise reports" },
];

/**
 * @summary Rows for one home's "How this home scores" graph on Compare.
 * Syntax: `ratings` is evidence.ratings for this home, `otherRatings` the other home's (or
 *   undefined); returns [{ key, label, note, score, ahead, state }].
 * Logic: a score is the stored 1-10 rank or null (never a guess). `ahead` is true only when both
 *   homes have that score and this one is strictly higher; a tie or a missing score marks nothing.
 * Connection: ScoreProfileCard in src/components/HomeCharts.tsx; ComparePage.
 */
export function scoreRows(ratings, otherRatings) {
  const read = (r) => (r && typeof r.score === "number" ? Math.max(1, Math.min(10, Math.round(r.score))) : null);
  return SCORE_ROWS.map((row) => {
    const score = read(ratings?.[row.key]);
    const other = read(otherRatings?.[row.key]);
    return { ...row, score, ahead: score !== null && other !== null && score > other, state: ratings?.[row.key]?.state ?? "data_unavailable" };
  });
}
