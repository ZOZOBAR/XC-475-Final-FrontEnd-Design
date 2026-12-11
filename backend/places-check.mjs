/**
 * @summary The automatic honesty check for the pre-written place cards (brief 18 §4c): pure
 *   functions only, no network, no file access.
 * Syntax: ES module of small exported functions; text in, plain objects out. A "pool" is the text
 *   a fact may rest on: one web source's title plus the passages the model cited from it, or the
 *   place's OpenStreetMap tags.
 * Logic: a fact (hours, address, kind, price level) is kept only when ONE source's pool or the
 *   OpenStreetMap tags contain it; the code, not the model, names the source of each kept fact. A
 *   description is kept only when it is two or three sentences, uses no praise word its sources
 *   lack, has no star rating, no quotation, no number the sources lack, and shares no run of 12
 *   or more words with a source. A dropped fact or description is simply absent from the card.
 * Connection: scripts/prewrite-places.mjs runs checkPlace() before it stores a place;
 *   scripts/check-places.mjs re-runs it over a stored file; backend/places-check.test.mjs tests it.
 */
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const PRAISE_WORDS = ["best", "famous", "beloved", "iconic", "must-visit", "must-see", "must-try", "renowned", "legendary", "amazing", "award-winning", "world-class", "favorite", "favourite", "top-rated", "finest", "greatest", "delicious", "excellent", "outstanding", "incredible", "perfect", "stunning", "unbeatable", "premier", "popular", "well-known", "acclaimed", "celebrated", "gem", "staple", "go-to", "authentic", "charming", "vibrant", "trendy", "upscale", "cozy", "cosy", "tasty", "great", "wonderful", "fantastic", "superb", "exceptional", "unique", "hotspot", "institution", "landmark", "elegant", "luxurious", "luxury", "stylish", "lively", "bustling", "welcoming", "high-quality", "premium"];

/**
 * @summary Is this web address a review site whose pages the cards must not rest on?
 * Syntax: a host name in ("www.yelp.ca"), true/false out; the pattern covers every country
 *   ending of the two sites. Logic: the cards carry no ratings and no review text, so pages
 *   that are mostly visitor reviews are left out as sources altogether.
 * Connection: scripts/prewrite-places.mjs drops such pages when it reads a search turn and
 *   when it loads stored records.
 */
export const isReviewSite = (host) => /(^|\.)(yelp|tripadvisor)\.[a-z.]{2,6}$/i.test(String(host ?? ""));

/**
 * @summary Does this site print the whole "$$$$" price scale on every place page?
 * Syntax: a page address in, true/false out; `new URL(...).hostname` is the site's name and the
 *   pattern covers its sub-sites ("app.wanderlog.com", "lv.foursquare.com"); a broken address is false.
 * Logic: Apple Maps, Foursquare and Wanderlog draw four dollar signs for every place and grey
 *   out the ones that do not apply. The greying is lost in the text NestQ stores, so a dive bar,
 *   a supermarket and a "cheap" restaurant all read "$$$$" there (found by reading 30 cards
 *   against their passages, Dec 11). A price level is therefore never taken from these pages.
 * Connection: checkPlace() below leaves these pages out when it looks for a price source; their
 *   hours, address and kind still count.
 */
export function showsWholePriceScale(url) {
  try {
    return /(^|\.)(maps\.apple\.com|foursquare\.com|wanderlog\.com)$/i.test(new URL(String(url)).hostname);
  } catch {
    return false;
  }
}

/** Syntax: lower case, accents and punctuation folded to spaces. Logic: makes "Café" match "cafe". */
export const norm = (text) => String(text ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9$:]+/g, " ").trim();
const words = (text) => norm(text).split(" ").filter(Boolean);

/**
 * @summary Every clock time written in a text, as minutes after midnight.
 * Syntax: three regular expressions walked with `matchAll`; a Set of numbers comes back.
 * Logic: reads "11:30 am", "9pm", "9 p.m.", "21:00", "noon" and "midnight"; in "5-10pm" the first
 *   number has no am/pm, so both readings are accepted. Midnight is 0 (24:00 folds to 0). A bare
 *   "11:00" counts as written (11:00), never guessed to be evening.
 * Connection: hoursSupported() compares the times of a stated fact with those of a pool.
 */
export function timesIn(text) {
  const out = new Set();
  const t = String(text ?? "").toLowerCase().replace(/\u202f|\u00a0/g, " ");
  const add = (h, m, half) => {
    let hour = Number(h) % 24;
    if (half === "p" && hour < 12) hour += 12;
    if (half === "a" && hour === 12) hour = 0;
    out.add((hour * 60 + Number(m ?? 0)) % 1440);
  };
  for (const m of t.matchAll(/\b(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s?m\b\.?/g)) add(m[1], m[2], m[3]);
  for (const m of t.matchAll(/\b(\d{1,2})(?::(\d\d))?\s*(?:-|–|—|to|until)\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s?m\b/g)) {
    add(m[1], m[2], "a");
    add(m[1], m[2], "p");
  }
  for (const m of t.matchAll(/\b([01]?\d|2[0-4]):([0-5]\d)\b(?!\s*[ap]\.?\s?m)/g)) add(m[1], m[2], null);
  if (/\bnoon\b/.test(t)) out.add(720);
  if (/\bmidnight\b/.test(t)) out.add(0);
  return out;
}

/**
 * @summary Reads a simple OpenStreetMap `opening_hours` value into one entry per weekday.
 * Syntax: "Mo-Fr 07:00-21:00; Sa,Su 08:00-20:00" in; `{ mon: "07:00-21:00", ... }` or null out.
 * Logic: handles day ranges, day lists, several time ranges, "off"/"closed" and "24/7". Anything
 *   else (months, holidays, sunrise, comments) returns null: the card then shows the tag as
 *   written instead of working out "open now" from a reading that might be wrong.
 * Connection: prewrite-places.mjs stores the result as the place's hours when the web gave none.
 */
const OSM_DAY = { mo: 0, tu: 1, we: 2, th: 3, fr: 4, sa: 5, su: 6 };
export function parseOsmHours(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (text === "24/7") return Object.fromEntries(DAYS.map((d) => [d, "00:00-24:00"]));
  const week = {};
  for (const rule of text.split(";").map((r) => r.trim()).filter(Boolean)) {
    const m = /^((?:mo|tu|we|th|fr|sa|su)(?:\s*[-,]\s*(?:mo|tu|we|th|fr|sa|su))*)\s+(off|closed|\d\d:\d\d\s*-\s*\d\d:\d\d(?:\s*,\s*\d\d:\d\d\s*-\s*\d\d:\d\d)*)$/i.exec(rule) ?? /^()(\d\d:\d\d\s*-\s*\d\d:\d\d(?:\s*,\s*\d\d:\d\d\s*-\s*\d\d:\d\d)*)$/.exec(rule);
    if (!m) return null;
    const days = new Set();
    if (!m[1]) DAYS.forEach((_, i) => days.add(i));
    for (const part of m[1].toLowerCase().split(",").map((p) => p.trim()).filter(Boolean)) {
      const [from, to] = part.split("-").map((d) => OSM_DAY[d.trim()]);
      if (to === undefined) days.add(from);
      else for (let i = from; ; i = (i + 1) % 7) {
        days.add(i);
        if (i === to) break;
      }
    }
    const hours = /off|closed/i.test(m[2]) ? "closed" : m[2].replace(/\s+/g, "");
    for (const i of days) week[DAYS[i]] = hours;
  }
  return DAYS.every((d) => week[d]) ? week : null;
}

/** Syntax: a `{ mon: "11:00-21:00" | "closed" }` object in, true/false out. Logic: the shape the
 *  card can compute "open now" from. Connection: checkPlace() refuses any other shape. */
export function validWeek(week) {
  return !!week && DAYS.every((d) => typeof week[d] === "string" && /^(closed|\d\d:\d\d-\d\d:\d\d(,\d\d:\d\d-\d\d:\d\d)*)$/.test(week[d]));
}

/**
 * @summary Is every clock time of the stated week written in the pool?
 * Logic: each opening and closing time must appear in the pool, the pool must talk about days or
 *   hours at all, and a day stated as closed needs the word "closed" in the pool. Which day has
 *   which hours is not provable from short passages, which is why every card says "Check before you go".
 */
export function hoursSupported(week, pool) {
  if (!validWeek(week)) return false;
  const have = timesIn(pool);
  const want = timesIn(DAYS.map((d) => week[d]).join(" "));
  if (want.size === 0) return false;
  for (const t of want) if (!have.has(t)) return false;
  const p = norm(pool);
  if (DAYS.some((d) => week[d] === "closed") && !/\bclosed\b/.test(p)) return false;
  return /\b(mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|daily|every day|hours|open|mo|tu|we|th|fr|sa|su)\b/.test(p);
}

/** Logic: the house number and the street's name must both be written in the pool. */
const STREET_FILLER = new Set(["north", "south", "east", "west", "n", "s", "e", "w", "the", "st", "street", "ave", "avenue", "rd", "road"]);
export function addressSupported(address, pool) {
  const a = words(address);
  const number = a.find((w) => /^\d+[a-z]?$/.test(w));
  const street = a.slice(number ? a.indexOf(number) + 1 : 0).find((w) => /^[a-z]{3,}$/.test(w) && !STREET_FILLER.has(w));
  if (!number || !street) return false;
  const p = new Set(words(pool));
  return p.has(number) && p.has(street);
}

/** Logic: every meaningful word of the stated kind ("sushi restaurant") must be in the pool
 *  (plural or singular). */
const KIND_FILLER = new Set(["and", "the", "with", "for", "shop", "store", "place", "spot"]);
export function kindSupported(kind, pool) {
  const stem = (w) => w.replace(/(es|s)$/, "");
  const want = words(kind).filter((w) => w.length > 2 && !KIND_FILLER.has(w));
  if (want.length === 0 || want.length > 5) return false;
  const p = new Set(words(pool).map(stem));
  return want.every((w) => p.has(stem(w)));
}

/** Logic: a price level counts only when the pool shows the same "$" signs on their own. */
export function priceSupported(level, pool) {
  if (!/^\${1,4}$/.test(String(level ?? ""))) return false;
  return new RegExp("(^|[^$])" + "\\$".repeat(level.length) + "($|[^$])").test(String(pool ?? ""));
}

/** Syntax: text in, a count out. Logic: sentence ends are . ! ? followed by a space or the end;
 *  common short forms ("St.", "Ave.", "a.m.") do not end a sentence. */
export function sentenceCount(text) {
  const t = String(text ?? "").replace(/\b(St|Ave|Rd|Dr|Mr|Mrs|Ms|Mt|Blvd|Inc|Co|No|vs|U\.S|a\.m|p\.m)\./gi, "$1").trim();
  return t.split(/[.!?]+(?=\s|$)/).filter((s) => s.trim()).length;
}

/** Logic: the longest run of consecutive words two texts share. Connection: the copied-text check. */
export function longestSharedRun(a, b) {
  const x = words(a), y = words(b);
  let best = 0;
  let prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i++) {
    const row = new Array(y.length + 1).fill(0);
    for (let j = 1; j <= y.length; j++) {
      if (x[i - 1] === y[j - 1]) {
        row[j] = prev[j - 1] + 1;
        if (row[j] > best) best = row[j];
      }
    }
    prev = row;
  }
  return best;
}

/**
 * @summary Checks one description against everything it may rest on; returns the problems found.
 * Syntax: `(description, pools, minSentences = 2)` where `pools` is a list of texts (each
 *   source's pool, the OSM pool, the kept facts); `{ ok, problems: string[] }` out.
 * Logic: the six rules in the file header. A praise word passes only when a pool has that word.
 * Connection: checkPlace(); a description with any problem is dropped and counted.
 */
export function checkDescription(description, pools, minSentences = 2) {
  const problems = [];
  const text = String(description ?? "").trim();
  const all = pools.join("\n");
  const n = sentenceCount(text);
  if (n < minSentences || n > 3) problems.push(`sentences:${n}`);
  if (text.length > 520) problems.push("too-long");
  const poolWords = new Set(words(all));
  const lower = ` ${text.toLowerCase()} `;
  for (const word of PRAISE_WORDS) {
    if (new RegExp(`[^a-z]${word.replace("-", "[- ]")}[^a-z]`).test(lower) && !word.split("-").every((part) => poolWords.has(part))) problems.push(`praise:${word}`);
  }
  if (/\b\d(\.\d)?\s*(\/\s*5|out of 5|stars?)\b|\bstars?\b|★|\brated\b|\bratings?\b|\breviewers?\b|\breviews?\b/i.test(text)) problems.push("rating-or-review");
  if (/["“”«»]/.test(text)) problems.push("quotation");
  // The card is about the place, not about where we read it: no talk of listings, sources or phone numbers.
  if (/\b(listed|listings?|phone number|sources?|passages?|search results?|openstreetmap)\b/i.test(text)) problems.push("meta");
  const poolNumbers = new Set(all.match(/\d+/g) ?? []);
  for (const number of text.match(/\d+/g) ?? []) if (!poolNumbers.has(number)) problems.push(`number:${number}`);
  for (const pool of pools) {
    if (longestSharedRun(text, pool) >= 12) {
      problems.push("copied-run");
      break;
    }
  }
  return { ok: problems.length === 0, problems };
}

/**
 * @summary Is a phrase the model copied as evidence really written in the stored text?
 * Syntax: both sides are folded with norm() (case, accents, punctuation), then a substring test.
 * Logic: an empty phrase is no evidence; a single short word is too little to count unless it
 *   is the whole claim's key word (three letters or more). Connection: the second look in
 *   scripts/prewrite-places.mjs (verifyPlace).
 */
export function evidenceFound(evidence, pool) {
  const e = norm(evidence);
  if (e.length < 3) return false;
  return ` ${norm(pool)} `.includes(` ${e} `);
}

/** Syntax: week object in, one readable line out ("Mon–Fri 11:00–21:00 · Sat closed").
 *  Connection: joined into the pool of kept facts so a description may repeat stated hours. */
export const weekText = (week) => (validWeek(week) ? DAYS.map((d) => `${d} ${week[d]}`).join(" ") : "");

/**
 * @summary Builds the stored record of one place from its OSM row, the model's answer and the
 *   passages the model cited: only what passes the checks survives.
 * Syntax: `osm` is a row of backend/data/places/<area>.osm.json; `answer` is the model's
 *   structured answer (or null when the search found nothing); `sources` is
 *   `[{ url, title, site, pageDate, snippets: string[] }]`; `review` is optional:
 *   `{ description }` (a corrected wording) or `{ drop: "<reason>" }`.
 * Logic: per fact, the first web source whose own pool supports it is its source; failing that,
 *   the OSM tag (when there is one) is shown instead, marked as OpenStreetMap; failing that the
 *   fact is absent. Status: "closed" when the model says closed and a pool says so; "unconfirmed"
 *   when the model could not find this place; "full" = hours, address and a passing description;
 *   "partial" = something from the web passed; "osm-only" = nothing from the web passed.
 * Connection: prewrite-places.mjs stores the return value; check-places.mjs recomputes it.
 */
export function checkPlace(osm, answer, sources, review = null) {
  const dropped = [];
  const osmWeek = parseOsmHours(osm.openingHours);
  const osmPool = [osm.name, osm.address, osm.openingHours, osmWeek ? weekText(osmWeek) : "", osm.osmKind, osm.cuisine, osm.kind].filter(Boolean).join(" \n ");
  const a = answer ?? {};
  const pools = (sources ?? []).map((s) => ({ url: s.url, text: [s.title, ...(s.snippets ?? [])].join(" \n ") }));
  // A page that also shows this place's street address is preferred: it is about this branch.
  const here = a.address ?? osm.address;
  // `from` narrows the pages a fact may rest on (the price level skips pages that print the whole scale).
  const firstSource = (test, from = pools) => (from.find((p) => test(p.text) && here && addressSupported(here, p.text)) ?? from.find((p) => test(p.text)))?.url ?? null;
  const facts = {};

  const week = a.hours && Array.isArray(a.hours) && a.hours.length ? Object.fromEntries(a.hours.map((h) => [h.day, String(h.hours ?? "").replace(/\s+/g, "")])) : null;
  if (week) {
    const src = validWeek(week) ? firstSource((p) => hoursSupported(week, p)) : null;
    if (src) facts.hours = { week, source: src };
    else dropped.push("hours");
  }
  if (!facts.hours && osm.openingHours) facts.hours = osmWeek ? { week: osmWeek, source: "osm" } : { text: osm.openingHours, source: "osm" };

  if (a.address) {
    const src = firstSource((p) => addressSupported(a.address, p));
    if (src) facts.address = { text: a.address, source: src };
    else if (!(osm.address && addressSupported(a.address, osm.address))) dropped.push("address");
  }
  if (!facts.address && osm.address) facts.address = { text: osm.address, source: "osm" };

  if (a.kind) {
    const src = firstSource((p) => kindSupported(a.kind, p));
    if (src) facts.kind = { text: a.kind, source: src };
    else if (kindSupported(a.kind, osmPool)) facts.kind = { text: a.kind, source: "osm" };
    else dropped.push("kind");
  }
  if (a.price_level) {
    const src = firstSource((p) => priceSupported(a.price_level, p), pools.filter((p) => !showsWholePriceScale(p.url)));
    if (src) facts.price = { text: a.price_level, source: src };
    else dropped.push("price");
  }

  let description = null;
  let descriptionProblems = [];
  // `review` comes from the second look (scripts/prewrite-places.mjs --verify, or a person):
  // a corrected wording replaces the first one and still has to pass every rule; a drop wins.
  const wording = review?.description ?? a.description;
  if (review?.drop && a.description) {
    descriptionProblems = ["review:" + review.drop];
    dropped.push("description");
  } else if (wording && a.found !== false && pools.length) {
    const factText = [facts.address?.text, facts.kind?.text, facts.hours?.week ? weekText(facts.hours.week) : facts.hours?.text].filter(Boolean).join(" \n ");
    // A corrected wording may be a single sentence: when the passages support only one, a
    // second sentence would be padding (the first run's padding is what the second look removes).
    const result = checkDescription(wording, [...pools.map((p) => p.text), osmPool, factText], review?.description ? 1 : 2);
    if (result.ok) description = wording.trim();
    else {
      descriptionProblems = result.problems;
      dropped.push("description");
    }
  }

  const allPools = pools.map((p) => p.text).join(" \n ");
  const webFacts = Object.values(facts).filter((f) => f.source !== "osm").length;
  let status;
  if (a.appears_closed === "closed" && /\b(permanently closed|has closed|closed its doors|closed permanently|now closed|closed for good|is closed|shut down|shuttered|closing)\b/i.test(allPools)) status = "closed";
  else if (!answer || a.found === false || pools.length === 0) status = webFacts || description ? "partial" : answer && a.found === false ? "unconfirmed" : "osm-only";
  else if (description && facts.hours && facts.address) status = "full";
  else if (description || webFacts) status = "partial";
  else status = "osm-only";
  // A place said to be closed without a passage that says so is not called closed: it cannot be confirmed.
  if (a.appears_closed === "closed" && status !== "closed") status = "unconfirmed";

  const used = new Set(Object.values(facts).map((f) => f.source));
  return { status, facts, description, dropped, descriptionProblems, usedSources: [...used].filter((u) => u !== "osm") };
}
