/**
 * Pre-written listing summaries: the fact packet a writer sees, and the checker every summary must pass.
 * Pure functions, no file access, so the build script, the backend test and (later) a database
 * loader all apply the same rules. See docs/listing-summaries.md.
 */
import { createHash } from "node:crypto";

/**
 * @summary Drops null, undefined and empty values so a packet only holds facts that exist.
 * Syntax: Object.entries/filter/fromEntries rebuilds an object without the empty keys; arrays and
 *   nested objects are cleaned recursively.
 * Logic: missing facts are listed once, by name, in packet.missing instead of as null fields, so
 *   the writer can say "not on record" without guessing a value.
 * Connection: used only by buildSummaryPacket() below.
 */
function clean(value) {
  if (Array.isArray(value)) return value.map(clean).filter((v) => v !== undefined);
  if (value && typeof value === "object") {
    const out = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)]).filter(([, v]) => v !== undefined));
    return Object.keys(out).length ? out : undefined;
  }
  return value === null || value === undefined || value === "" ? undefined : value;
}

/**
 * @summary Turns one full evidence record into the small set of facts a generic summary may use.
 * Syntax: `?.` reads a field that may be absent without throwing; `??` supplies null when it is.
 *   Returns `{ packet, factsHash }`; factsHash is the first 16 hex characters of sha256(packet).
 * Logic: copies values from the record, never computes new numbers, so every number in the packet
 *   is in the record. Leaves out on purpose: safety (neighbourhood police counts; the generic
 *   summary is not a safety rating), all 1-10 ranks (no score in a summary), owner names (an owner
 *   of record is not the responsible party; the summary only says whether one is on record),
 *   coordinates, ids and links. Each fact keeps the record's own caveat in `note`.
 *   Second argument: the building's row from public/buildings/violations.json (City building-code
 *   violations with open/closed status, keyed by the matched parcel id), `{ row, items }` or null.
 *   Only an open count above zero is added, with the latest open date and the file's own caveat.
 *   A condo building whose year built is 1999 gets yearBuilt null (listed in `missing`): that
 *   year is a placeholder shared by most condo records here, and stating it would pass on an error.
 *   `building.housingType` is false when the matched parcel's tax type is not a home (repair garage,
 *   office, tax-exempt building...): the summary must then say so and suggest asking for the
 *   exact address, and the listing goes on the review list for Dhruv.
 * Connection: scripts/prewrite-summaries.mjs writes packets for each batch; checkSummary() below
 *   checks a summary against the same packet; factsHash is stored with each saved summary so
 *   backend/summaries.test.mjs can tell when the evidence changed under it.
 */
export const HOUSING_TYPES = ["Apartment building, 7+ units", "Apartments, 4-6 units", "Condominium building", "Residential + commercial", "Single-family", "Two-family", "Three-family"];
export function buildSummaryPacket(ev, isd = null) {
  const np = ev.nearestParcel ?? {};
  const rs = ev.records?.rentsmart ?? null;
  const t = rs?.byType ?? {};
  const nb = ev.nearby ?? {};
  const pa = ev.ratings?.priceAreaBenchmark ?? null;
  const val = (f) => f?.value ?? null;
  // 132 of the 217 shown condo buildings carry year built 1999, often with a remodel year before it:
  // a placeholder in the City's condo record, not a real year (found in batch 1, 2026-12-06).
  const condoPlaceholder = val(np.buildingType) === "Condominium building" && val(np.yearBuilt) === 1999;
  const missing = [];
  const need = (name, v) => {
    if (v === null || v === undefined) missing.push(name);
    return v;
  };
  const packet = clean({
    id: ev.listingId,
    area: ev.neighborhood,
    beds: ev.beds,
    rent: ev.rent,
    advertised: ev.observedDate,
    availability: { state: ev.availability?.state, note: ev.availability?.note },
    baths: need("bathrooms", ev.baths ?? null),
    building: {
      address: val(np.address),
      addressNote: "the matched building from the City's tax record; which unit is not known",
      type: val(np.buildingType),
      housingType: HOUSING_TYPES.includes(val(np.buildingType)),
      yearBuilt: need("yearBuilt", condoPlaceholder ? null : val(np.yearBuilt)),
      yearBuiltNote: condoPlaceholder ? "the City's condo record gives a year that most condo buildings share (a placeholder), so the year built is treated as unknown" : null,
      yearRemodeled: val(np.yearRemodeled),
      units: np.unitsInBuilding?.value ?? null,
      unitsNote: np.unitsInBuilding?.note ?? null,
      condition: val(np.condition) === null ? need("condition", null) : { value: val(np.condition), note: np.condition?.note },
      heating: val(np.heating) === null ? need("heating", null) : { value: val(np.heating), note: np.heating?.note },
      airConditioning: val(np.airConditioning) === null ? need("airConditioning", null) : { value: val(np.airConditioning), note: np.airConditioning?.note },
      parkingSpaces: need("parking", val(np.parking)),
      ownerOfRecord: val(np.ownerOfRecord) ? "one owner of record is listed (name left out on purpose)" : np.ownerOfRecord?.note ?? need("ownerOfRecord", null),
      ownerLivesThere: val(np.ownerOccupied),
      ownerNote: "an owner of record is not the person or company responsible for repairs or management",
    },
    fairRent: ev.fairRent?.hudSafmr ? { zip: ev.fairRent.zip, hudFairRent: ev.fairRent.hudSafmr, deltaPct: ev.fairRent.deltaPct, note: "HUD's ZIP-wide benchmark, not an appraisal of this home" } : need("fairRent", null),
    sameMonthMedian: pa?.medianRent ? { medianRent: pa.medianRent, basis: pa.basis } : null,
    cityRecords: rs
      ? rs.total > 0
        ? {
            total: rs.total,
            period: rs.period,
            earliest: rs.earliestDate,
            latest: rs.latestDate,
            byType: t,
            note: "RentSmart has no open/closed status; a report is not a repair status. Enforcement tickets are mostly trash and sidewalk.",
          }
        : { total: 0, period: rs.period, note: rs.note }
      : null,
    flag: (ev.flags ?? []).map((f) => f.evidence)[0] ?? null,
    buildingCodeViolations:
      isd?.row?.[0] > 0
        ? {
            open: isd.row[0],
            latestOpen: (isd.items ?? []).map((i) => i[0]).filter(Boolean).sort().pop() ?? null,
            note: "City Inspectional Services building-code cases for the matched building. Open means the City's case is open; the record doesn't say whether the work has since been done. Building level, not this unit.",
          }
        : null,
    tStop: nb.tStop?.walkMin != null ? { name: nb.tStop.name, walkMin: nb.tStop.walkMin, distM: nb.tStop.distM, note: "routed walk" } : need("tStop", null),
    park: nb.park ? { name: nb.park.name, distM: nb.park.distM, note: "straight-line distance to the park edge" } : null,
    grocery: nb.grocery ? { name: nb.grocery.name, kind: nb.grocery.kind, distM: nb.grocery.distM, note: "straight-line" } : null,
    cafe: nb.cafe ? { name: nb.cafe.name, distM: nb.cafe.distM, note: "straight-line" } : null,
    majorRoad: nb.majorRoad ? { name: nb.majorRoad.name, kind: nb.majorRoad.kind, distM: nb.majorRoad.distM, note: "straight-line" } : null,
    noiseReports: nb.noiseReports?.value != null ? { count: nb.noiseReports.value, radiusM: nb.noiseReports.radiusM, window: nb.noiseReports.window, note: "a report is not a sound measurement" } : null,
  });
  packet.missing = missing;
  const factsHash = createHash("sha256").update(JSON.stringify(packet)).digest("hex").slice(0, 16);
  return { packet, factsHash };
}

/**
 * @summary Collects every number written in a piece of text or JSON, normalised for comparison.
 * Syntax: dates (2026-09-30, 2026-09) are read first as one token each and give only their year,
 *   so the day "30" in "2021-12-30" cannot excuse an invented 30. Then the regex matches digit runs
 *   with optional thousands commas and decimals ("$1,700", "38%"); commas are removed and Number()
 *   drops leading zeros, so "02134" and 2134 compare equal.
 * Logic: one tokenizer for both sides keeps the comparison fair.
 * Connection: used by packetNumbers() and checkSummary().
 */
export function numbersIn(text) {
  const out = [];
  const rest = String(text).replace(/\b(\d{4})-\d{2}(?:-\d{2})?\b/g, (_, year) => {
    out.push(Number(year));
    return " ";
  });
  // A comma counts as a thousands separator only before exactly three digits, so "$1,700" is 1700
  // but a JSON array "[4,2]" is 4 and 2.
  for (const s of rest.match(/\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?/g) ?? []) out.push(Number(s.replace(/,/g, "")));
  return out;
}

/**
 * @summary The set of numbers a summary may use: those in the packet, minus the listing id.
 * Syntax: a Set of numbers; the id is removed first because its hex digits are not facts.
 * Logic: the packet only copies record values, so "in the packet" implies "in the record".
 * Connection: checkSummary(); the script also asserts each packet number is in the full record.
 */
export function packetNumbers(packet) {
  const { id: _id, ...rest } = packet;
  void _id;
  return new Set(numbersIn(JSON.stringify(rest)));
}

const NUMBER_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 };
const NEGATION = /\b(not|no|none|nothing|unknown|missing|isn't|aren't|doesn't|don't|didn't|without|whether)\b/i;
// Each rule: [name, pattern, mode]. "always": never allowed. "negated": only in a sentence with a
// negation ("don't say whether they were fixed"). "owner": only as "the owner of record is not...".
const BANNED = [
  ["advice", /\b(recommend\w*|suggest\w*|should (rent|apply|take|sign|avoid|skip|consider)|worth (it|renting|a look|considering|checking)|good deal|great deal|bargain|steal|avoid|must-see|don't miss|perfect for|ideal for|best|great value|good value|overpriced|underpriced|too expensive|a must)\b/i, "always"],
  ["score", /(\/\s*10\b|out of (10|ten)\b|\bscore\w*|\brating\w*|\branks?\b|\branked\b|\boverall\b|\bgrade[ds]?\b|\bstars?\b)/i, "always"],
  ["safety", /\b(safe|safer|safest|unsafe|safety|crime\w*|dangerous|sketchy|police)\b/i, "always"],
  ["quiet-judgement", /\b(quiet|quieter|noisy|loud|peaceful|calm)\b/i, "always"],
  ["unit-feature", /\b(spacious|cozy|cosy|bright|sunny|renovated|updated|modern|luxury|charming|stunning|beautiful|laundry|dishwasher|hardwood|balcony|pets?|elevator|gym|furnished|utilities included|floor)\b/i, "always"],
  ["repair-status", /\b(fixed|repaired|resolved|cleared|addressed|taken care of|corrected|still open|outstanding|closed|dealt with)\b/i, "negated"],
  ["landlord", /\blandlords?\b/i, "always"],
  ["owner-responsibility", /\b(manag\w*|responsible|in charge|runs the building|handles? repairs)\b/i, "owner"],
  ["bathrooms", /\bbath(room)?s?\b/i, "negated"],
  // Listing locations are approximate and only the building is matched (Ved, 2026-12-06).
  ["near-door", /\b(from the door|front door|doorstep|right (by|next to|outside|across)|steps (from|away)|next door|around the corner)\b/i, "always"],
  ["distance-as-time", /(\b(less|under) (than )?a minute\b|\ba minute's\b|\bseconds? (away|walk)\b|\bon foot\b|\b0-minute\b|\bzero minutes?\b)/i, "always"],
  ["match-wording", /\b(it is|it's|this (home|unit|apartment|place|studio|listing) is|the (home|unit|apartment) is) (in|inside|part of|located in) (a|an|the)\b[^.]{0,40}\b(building|house|condo)/i, "always"],
  ["fraction-or-multiple", /\b(dozens?|half|twice|double|triple|quarter|percent more|times (more|higher|lower))\b/i, "always"],
];

/**
 * @summary Splits a summary into sentences without breaking on "$1,700.00"-style numbers.
 * Syntax: split on ., ! or ? followed by whitespace and an uppercase letter, digit or quote.
 * Logic: the writing rules forbid abbreviations with periods, so this is enough; addresses in the
 *   data carry no periods (checked over all 1,220 shown listings on 2026-12-06).
 * Connection: checkSummary().
 */
export function sentencesOf(text, names = []) {
  let masked = text.trim();
  for (const n of names) if (n && n.includes(".")) masked = masked.split(n).join(n.replace(/\./g, "\u2024"));
  return masked.split(/(?<=[.!?])\s+(?=[A-Z0-9"'$])/).filter(Boolean).map((s) => s.replace(/\u2024/g, "."));
}

/**
 * @summary Names of places and the address from a packet, used to protect periods inside them.
 * Connection: checkSummary() passes these to sentencesOf() and strips them before the
 *   abbreviation check, so "James H. Roberts Playground" is one name, not two sentences.
 */
export function placeNames(packet) {
  return [packet.building?.address, packet.tStop?.name, packet.park?.name, packet.grocery?.name, packet.cafe?.name, packet.majorRoad?.name].filter(Boolean);
}

/**
 * @summary Returns every rule a summary breaks; an empty array means it may be saved.
 * Syntax: `problems.push({ rule, detail })`; regexes with \b match whole words; `i` ignores case.
 * Logic, in order:
 *   1. 2 to 4 sentences, 25 to 120 words, plain text (no line breaks, markdown or brackets lists).
 *   2. Every digit number and number word (two..thousand) must be in the packet. "one" is not
 *      checked because it is also a pronoun.
 *   3. The asking rent must appear, and the availability caveat must be kept: the data marks
 *      availability not_verified, so a sentence must say it is "not verified" or "may no longer be
 *      available" (the record's own note).
 *   3b. Required wording (Ved, 2026-12-06): "matched" (the building is a match, not a fact);
 *      "HUD's fair-rent guide (a federal benchmark)" whenever HUD has a figure; open building-code
 *      violations (count, latest year, "whether" caveat, one sentence) whenever there are any; for a
 *      non-housing tax type, a suggestion to ask for the exact address.
 *   4. Banned topics: advice, scores and ranks, safety, quiet/noisy judgements, unit features no
 *      source gives, "from the door"-style closeness (locations are approximate), distance turned
 *      into time, "it is in a ... building" (say "matched"); repair-status words only inside a
 *      negated sentence; manager words only as "the owner of record is not ...".
 *   5. If City reports exist and are mentioned, the summary must say the records do not show
 *      whether problems were fixed (a complaint is not a repair status).
 *   6. Facts listed in packet.missing (heating, air conditioning, parking, year built, condition)
 *      may only be mentioned in a negated sentence, so a missing fact is never stated as known.
 *   7. Distances in metres must say "about", "within" or "in a straight line"; a 0-minute T walk is
 *      given as a distance, not as time.
 *   8. No owner name; a unit range ("4-6 units") must not be turned into a single number (caught
 *      by rule 2 unless the number is the range end, which rule 8 also rejects).
 * Connection: scripts/prewrite-summaries.mjs (check, merge, verify) and backend/summaries.test.mjs.
 */
export function checkSummary(text, packet, { ownerName = null } = {}) {
  const problems = [];
  const add = (rule, detail) => problems.push({ rule, detail });
  if (typeof text !== "string" || !text.trim()) return [{ rule: "empty", detail: "no text" }];
  const names = placeNames(packet);
  const sentences = sentencesOf(text, names);
  const words = text.trim().split(/\s+/).length;
  if (sentences.length < 2 || sentences.length > 4) add("sentences", `${sentences.length} sentences (need 2 to 4)`);
  if (words < 25 || words > 120) add("length", `${words} words (need 25 to 120)`);
  if (/[\n*#_[\]{}<>|]/.test(text)) add("format", "plain text only (no line breaks, markdown or brackets)");
  if (/\b(e\.g|i\.e|etc|approx|St|Ave|Av|Mt|Dr)\.(?=\s|$)/.test(names.reduce((t, n) => t.split(n).join(""), text))) add("format", "no abbreviations with a period");

  const allowed = packetNumbers(packet);
  // Place names are record facts ("7-Eleven"), so their digits and number words are not checked.
  const plain = names.reduce((t, n) => t.split(n).join("_"), text);
  for (const n of numbersIn(plain)) if (!allowed.has(n)) add("number", `${n} is not in this listing's record`);
  for (const m of plain.toLowerCase().matchAll(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b/g))
    if (!allowed.has(NUMBER_WORDS[m[1]])) add("number", `"${m[1]}" (${NUMBER_WORDS[m[1]]}) is not in this listing's record`);

  if (!numbersIn(text).includes(packet.rent)) add("rent", `the asking rent ($${packet.rent.toLocaleString("en-US")}) is not stated`);
  if (!sentences.some((s) => /availab/i.test(s) && /(not (been )?verified|isn't verified|may no longer be available|might no longer be available|may not still be available)/i.test(s)))
    add("availability", 'keep the caveat: say availability is "not verified" or that it "may no longer be available"');
  if (/\bavailable (now|today|immediately)\b|\bis available\b|\bstill available\b(?![^.]*\b(not|whether|may|might)\b)/i.test(text) && !/may no longer|not verified|whether/i.test(text))
    add("availability", "do not say it is available");

  // Required wording (Ved, 2026-12-06): the building is a match, not a fact; HUD is explained in
  // every summary because each is read on its own; open building-code cases are always mentioned.
  if (!/\bmatched\b/i.test(text)) add("matched", 'say the ad was "matched" to the building (the building is a match, not a fact)');
  if (packet.fairRent && !text.includes("HUD's fair-rent guide (a federal benchmark)")) add("hud", 'write "HUD\'s fair-rent guide (a federal benchmark)"');
  const bcv = packet.buildingCodeViolations;
  if (bcv && !sentences.some((s) => /\bopen\b/i.test(s) && numbersIn(s).includes(bcv.open) && /\bbuilding[- ]code\b/i.test(s) && /\bwhether\b/i.test(s)))
    add("open-violations", `mention the ${bcv.open} open building-code violation(s), the latest date, and that the record doesn't say whether the work was done, in one sentence`);
  if (bcv?.latestOpen && !numbersIn(text).includes(Number(bcv.latestOpen.slice(0, 4)))) add("open-violations", "give the year of the latest open building-code violation");
  if (packet.building?.housingType === false && !/\bexact\b[^.]{0,30}\baddress\b/i.test(text)) add("non-housing", "the matched parcel is not a housing type: say what the record lists and suggest asking for the exact address");
  if (packet.tStop?.walkMin === 0 && /\bminute/i.test(sentences.find((s) => s.includes(packet.tStop.name)) ?? "")) add("distance-as-time", "the T stop walk is 0 minutes in the record: give the distance in metres instead");

  // Place names are facts from the record ("Star Market", "Brighton Common"), so they are not judged.
  const unnamed = sentences.map((s) => names.reduce((t, n) => t.split(n).join("_"), s));
  for (const [rule, re, mode] of BANNED) {
    for (const s of unnamed) {
      if (!re.test(s)) continue;
      const allowed = mode === "negated" ? NEGATION.test(s) : mode === "owner" ? /owner of record/i.test(s) && /\b(not|isn't)\b/i.test(s) : false;
      if (!allowed) add(rule, `"${s.match(re)[0]}" in: ${s}`);
    }
  }

  const rec = packet.cityRecords;
  if (rec?.total > 0 && /\b(violation|complaint|ticket|citation|service request)s?\b|\bcity (records?|reports?)\b|\breports? (for|on|about) (this|the) (building|parcel)\b/i.test(text.replace(/noise reports?/gi, ""))) {
    if (!/\b(whether|if)\b[^.]{0,40}\b(fixed|repaired|resolved)\b|not a repair status|open or closed/i.test(text))
      add("repair-caveat", "say the City records do not show whether the problems were fixed");
  }

  const missingWords = { heating: /\bheat(ing|ed)?\b/i, airConditioning: /\b(air[- ]condition\w*|a\/c|central air)\b/i, parking: /\bparking\b/i, yearBuilt: /\bbuilt\b/i, condition: /\bcondition\b/i, tStop: /\b(T stop|subway|station)\b/i, fairRent: /\b(HUD|fair rent|fair-rent|fair market)\b/i };
  for (const key of packet.missing ?? []) {
    const re = missingWords[key];
    if (!re) continue;
    for (const s of sentences) if (re.test(s) && !NEGATION.test(s)) add("missing-fact", `${key} is missing from the record but this sentence states it: ${s}`);
  }

  for (const s of sentences) if (/\d[\d,]*\s*(m|meters|metres)\b/i.test(s) && !/\b(about|around|roughly|straight|within|walk)\b/i.test(s)) add("distance", `say "about" or "in a straight line" for distances in metres: ${s}`);

  if (ownerName && text.toLowerCase().includes(String(ownerName).toLowerCase())) add("owner-name", "leave the owner's name out");
  if (packet.building?.unitsNote && packet.building.units == null) {
    const range = String(packet.building.unitsNote).match(/^(\d+)(?:-(\d+)| or more)/);
    if (range && new RegExp(`\\b(${range[1]}${range[2] ? "|" + range[2] : ""}) units\\b`, "i").test(text) && !new RegExp(`${range[1]}\\s*(-|to|or more)`, "i").test(text))
      add("units-range", `the tax class gives a range (${packet.building.unitsNote}); do not state a single count`);
  }
  return problems;
}
