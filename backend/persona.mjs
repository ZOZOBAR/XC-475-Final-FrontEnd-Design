/**
 * @summary Persona + personalised "AI review" written by rules, shared by browser and server.
 * Syntax: plain ES module with pure functions (no I/O, no dates read inside), so the same code
 *   runs in the React app, in tests and later behind an API route.
 * Logic: 1) every survey answer, filter change or free-text sentence is a SIGNAL that updates a
 *   small persona object (what this renter said they want); 2) reviewListing() compares that
 *   persona with one listing's evidence object and writes short sentences: what matches, what
 *   does not, what is unknown, and questions to ask. Sentences are assembled only from evidence
 *   fields and their states. Nothing is predicted, and a value that is not verified is said to be
 *   not verified. 3) buildModelPacket() returns the same facts as a compact packet plus a prompt,
 *   so a language model can later rewrite the wording without being given anything else.
 * Connection: src/data/persona.ts (browser storage + React glue) imports this file; tests in
 *   backend/persona.test.mjs. Evidence objects come from public/evidence/<area>.json
 *   (scripts/refresh-listing-evidence.mjs). No account exists yet, so the persona lives in the
 *   visitor's browser.
 */
export const DESTINATIONS = {
  "bu-charles-river": "BU Charles River Campus",
  "bu-medical": "BU Medical Campus",
  northeastern: "Northeastern University",
  "longwood-medical": "Longwood Medical Area",
  "downtown-crossing": "Downtown Crossing",
  "harvard-square": "Harvard Square",
  mit: "MIT",
};
export const PRIORITIES = ["price", "commute", "quiet", "safety", "maintenance", "dailyLife", "transit", "parks"];
export const DISCLAIMER = "Information from public records, not advice. Check the home yourself before you sign.";

/**
 * @summary A blank persona: nothing is assumed about the renter.
 * Syntax: priorities hold 0 (not stated), 1 (matters) or 2 (must-have).
 * Logic: null means "not said yet"; the review skips topics the renter never raised.
 * Connection: starting point for applySignal(); stored by src/data/persona.ts.
 */
export function emptyPersona() {
  return {
    schemaVersion: 1,
    budget: null,
    beds: null,
    destination: null,
    commuteMode: "walk",
    maxCommuteMin: null,
    areas: [],
    moveIn: null,
    priorities: Object.fromEntries(PRIORITIES.map((p) => [p, 0])),
    signals: [],
    // Added for the learning persona (brief 12): what the visitor did, which guesses they
    // removed, and their own paragraph. Older saved personas simply lack these and get the
    // empty values when read (src/data/persona.ts spreads a saved persona over this object).
    events: [],
    dismissed: [],
    paragraph: null,
  };
}
const clampPriority = (n) => Math.max(0, Math.min(2, Math.round(Number(n) || 0)));
const DEST_WORDS = [
  [/\b(bu med|boston medical|bmc)\b/i, "bu-medical"],
  [/\b(bu|boston university)\b/i, "bu-charles-river"],
  [/\b(northeastern|neu)\b/i, "northeastern"],
  [/\b(longwood|lma)\b/i, "longwood-medical"],
  [/\b(downtown|financial district)\b/i, "downtown-crossing"],
  [/\bharvard\b/i, "harvard-square"],
  [/\bmit\b/i, "mit"],
];
/**
 * @summary Reads a free-text sentence ("quiet 2 bed near BU under $2,800") into persona fields.
 * Syntax: regular expressions; returns only the fields it found, never a guess.
 * Logic: looks for a dollar amount, a bedroom count, a known destination and priority words.
 *   Anything it does not recognise is ignored rather than interpreted.
 * Connection: applySignal({ type: "freeText" }); the landing page's sentence box.
 */
export function parseFreeText(text) {
  const t = String(text ?? "").slice(0, 400);
  const out = { priorities: {} };
  const money = /\$\s?(\d{1,2}(?:,\d{3}|\d{2,3}))|(?:under|below|max(?:imum)?|budget(?: of)?)\s+\$?(\d{1,2}(?:,\d{3}|\d{2,3}))/i.exec(t);
  if (money) out.budget = Number((money[1] ?? money[2]).replace(/,/g, ""));
  const beds = /\b(\d)\s*(?:-|\s)?(?:bed(?:room)?s?|br|bd)\b/i.exec(t);
  if (/\bstudio\b/i.test(t)) out.beds = 0;
  else if (beds) out.beds = Number(beds[1]);
  for (const [re, id] of DEST_WORDS)
    if (re.test(t)) {
      out.destination = id;
      break;
    }
  const mins = /\b(\d{1,2})\s*(?:min|minutes?)\b/i.exec(t);
  if (mins) out.maxCommuteMin = Number(mins[1]);
  if (/\b(bike|biking|cycle|cycling)\b/i.test(t)) out.commuteMode = "bike";
  const words = { quiet: /\b(quiet|calm|peaceful)\b/i, safety: /\b(safe|safety)\b/i, price: /\b(cheap|affordable|budget|low rent)\b/i, commute: /\b(close to|near|walk to|commute)\b/i, dailyLife: /\b(cafes?|coffee|groceries|grocery|shops|restaurants|lively)\b/i, transit: /\b(t stop|subway|train|green line|red line|orange line|transit)\b/i, parks: /\b(parks?|green space|outdoors)\b/i, maintenance: /\b(well[- ]maintained|good landlord|no problems|maintenance)\b/i };
  for (const [k, re] of Object.entries(words)) if (re.test(t)) out.priorities[k] = /\b(must|need|have to|really)\b/i.test(t) ? 2 : 1;
  return out;
}
/**
 * @summary Applies one signal to a persona and returns a NEW persona (the old one is untouched).
 * Syntax: signal = { type: "survey" | "filter" | "freeText" | "reset", ...payload, at? }.
 * Logic: survey/filter payloads set fields directly; freeText goes through parseFreeText();
 *   every signal is appended to `signals` (last 50) so the UI can show why the review says what
 *   it says. Unknown keys are ignored. A filter set back to "any" clears the field.
 * Connection: called by src/data/persona.ts on each survey answer and each filter change.
 */
export function applySignal(persona, signal) {
  if (signal?.type === "reset") return emptyPersona();
  const p = { ...persona, priorities: { ...persona.priorities }, areas: [...persona.areas], signals: [...persona.signals] };
  const set = (patch) => {
    if (patch.budget !== undefined) p.budget = Number.isFinite(Number(patch.budget)) && Number(patch.budget) > 0 ? Number(patch.budget) : null;
    if (patch.beds !== undefined) p.beds = patch.beds === null || patch.beds === "" ? null : Number(patch.beds);
    if (patch.destination !== undefined) p.destination = patch.destination in DESTINATIONS ? patch.destination : null;
    if (patch.commuteMode !== undefined) p.commuteMode = patch.commuteMode === "bike" ? "bike" : "walk";
    if (patch.maxCommuteMin !== undefined) p.maxCommuteMin = Number(patch.maxCommuteMin) > 0 ? Number(patch.maxCommuteMin) : null;
    if (patch.moveIn !== undefined) p.moveIn = patch.moveIn || null;
    if (patch.area !== undefined) p.areas = patch.area && patch.area !== "any" ? [String(patch.area)] : [];
    if (Array.isArray(patch.areas)) p.areas = patch.areas.map(String).slice(0, 8);
    if (patch.quiet !== undefined && typeof patch.quiet === "boolean") p.priorities.quiet = patch.quiet ? Math.max(1, p.priorities.quiet) : 0;
    for (const [k, v] of Object.entries(patch.priorities ?? {})) if (PRIORITIES.includes(k)) p.priorities[k] = clampPriority(v);
  };
  if (signal?.type === "freeText") {
    // `answers` is the reading the server already checked (brief 12, PR 3); without it the
    // rules below read the text. Either way only known fields can be set.
    set(signal.answers && typeof signal.answers === "object" ? signal.answers : parseFreeText(signal.text));
    // Keep the visitor's own words (trimmed to 1,000 characters) so the panel can show them.
    p.paragraph = String(signal.text ?? "").trim().slice(0, 1000) || null;
  }
  else if (signal?.type === "survey") set(signal.answers ?? {});
  else if (signal?.type === "filter") set({ [signal.key]: signal.value });
  else return persona;
  p.signals.push({ type: signal.type, key: signal.key ?? null, at: signal.at ?? null });
  p.signals = p.signals.slice(-50);
  return p;
}
/**
 * @summary One-line description of what the persona holds ("2 bed · up to $2,800 · quiet …").
 * Syntax: array of fragments joined by " · "; empty array when nothing was stated.
 * Logic: lets the UI show the renter what the review is based on, and edit it.
 * Connection: review.basedOn; shown above the review.
 */
export function describePersona(p) {
  const out = [];
  if (p.beds !== null) out.push(p.beds === 0 ? "studio" : `${p.beds} bed`);
  if (p.budget) out.push(`up to $${p.budget.toLocaleString("en-US")}/month`);
  if (p.destination) out.push(p.maxCommuteMin ? `within a ${p.maxCommuteMin}-minute ${p.commuteMode === "bike" ? "bike ride" : "walk"} of ${DESTINATIONS[p.destination]}` : `close to ${DESTINATIONS[p.destination]} ${p.commuteMode === "bike" ? "by bike" : "on foot"}`);
  if (p.areas.length) out.push("in " + p.areas.join(" or "));
  const wants = PRIORITIES.filter((k) => p.priorities[k] > 0 && !(k === "commute" && p.destination) && !(k === "price" && p.budget));
  const label = { price: "lower rent", commute: "a short commute", quiet: "a quiet street", safety: "neighbourhood safety", maintenance: "a well-kept building", dailyLife: "cafes and shops nearby", transit: "a T stop nearby", parks: "a park nearby" };
  if (wants.length) out.push("cares about " + wants.map((k) => label[k] + (p.priorities[k] === 2 ? " (must-have)" : "")).join(", "));
  return out;
}

const money = (n) => "$" + Math.round(n).toLocaleString("en-US");

/**
 * @summary Rewrites computer-style dates in a sentence as plain English.
 * Syntax: three `replace` passes with regular expressions. `(?<![\d-])` and `(?![\d-])` stop a
 *   match inside a longer run of digits, so a street range like "2031-2309" is left alone.
 * Logic: 1) a range ("in 2026-01-01 to 2026-11-30", "between 2022-08-22 and 2026-11-02") is
 *   given to the month: "from January to November 2026", "between August 2022 and November
 *   2026"; a range inside one month is "in March 2026". 2) a single date keeps its day: "since December 30, 2021". 3) "Advertised 2026-09"
 *   becomes "Advertised in September 2026". Anything that is not a real month is left as it is.
 * Connection: every sentence of explainListing() and reviewListing() passes through here, so the
 *   rule-written review, the records list and the packet sent to the model read the same
 *   (backend/ai-review.mjs uses it for its building-code line too).
 */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ISO_DAY = "(?<![\\d-])((?:19|20)\\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])(?![\\d-])";
export function plainDates(text) {
  if (typeof text !== "string") return text;
  const month = (m) => MONTHS[Number(m) - 1];
  return text
    .replace(new RegExp("(\\bin |\\bbetween |\\bfrom )?" + ISO_DAY + " (to|and) " + ISO_DAY, "g"), (_, lead, y1, m1, _d1, join, y2, m2) => {
      const span = y1 === y2 ? (m1 === m2 ? month(m1) + " " + y1 : month(m1) + " " + join + " " + month(m2) + " " + y2) : month(m1) + " " + y1 + " " + join + " " + month(m2) + " " + y2;
      // Both dates in one month: "in March 2026", whatever word led the range ("between March
      // 2026" reads wrong).
      if (y1 === y2 && m1 === m2) return (lead ? "in " : "") + span;
      return (lead === "in " ? "from " : lead ?? "") + span;
    })
    .replace(new RegExp(ISO_DAY, "g"), (_, y, m, d) => month(m) + " " + Number(d) + ", " + y)
    .replace(/\bAdvertised ((?:19|20)\d{2})-(0[1-9]|1[0-2])(?![\d-])/g, (_, y, m) => "Advertised in " + month(m) + " " + y);
}
const plainAll = (items) => items.map((item) => (typeof item === "string" ? plainDates(item) : { ...item, text: plainDates(item.text) }));
const unverified = (state) => state === "not_verified";
const caveat = (state) => (unverified(state) ? " (not verified: this listing's map pin is approximate)" : "");
const fit = (topic, verdict, text, source) => ({ topic, verdict, text, source: source ?? null });
/**
 * @summary Plain-language explanations of what each record on a listing means (no persona).
 * Syntax: returns `{ topic, text, state }[]`; each text is built from one evidence block.
 * Logic: the "explain this" layer. It restates the record, says where it comes from and what it
 *   does NOT prove (a report is not a repair status; an owner of record is not the manager).
 * Connection: used by reviewListing() for the basics and directly by a Property page.
 */
export function explainListing(ev) {
  const out = [];
  const np = ev.nearestParcel ?? {};
  const match = ev.parcel?.match ?? "none";
  if (match === "verified") out.push({ topic: "building", state: "records_found", text: `The regional listing file (MAPC) and the City's parcel map agree this listing is at ${np.address?.value ?? "the matched parcel"}. The building facts below are that building's tax record.` });
  else if (match === "approximate") out.push({ topic: "building", state: "not_verified", text: `MAPC links this listing to the parcel at ${np.address?.value ?? "an address we could not read"}, but its map pin does not fall on that parcel, so treat the building facts as likely, not confirmed.` });
  else out.push({ topic: "building", state: "not_verified", text: "The listing file gives no parcel for this home and its map pin is approximate, so no building record is attached. Ask for the exact address, then look it up." });
  if (np.yearBuilt?.value) out.push({ topic: "building", state: np.yearBuilt.state, text: `Built in ${np.yearBuilt.value}${np.yearRemodeled?.value ? `, remodelled in ${np.yearRemodeled.value}` : ""}. ${np.buildingType?.value ?? ""}${np.unitsInBuilding?.value ? ` with ${np.unitsInBuilding.value} units` : np.unitsInBuilding?.note ? ` (${np.unitsInBuilding.note})` : ""}.`.trim() });
  if (np.ownerOfRecord?.value) out.push({ topic: "owner", state: "records_found", text: `The tax record lists ${np.ownerOfRecord.value} as the owner of record${np.ownerOccupied?.value === true ? ", and marks the building owner-occupied" : np.ownerOccupied?.value === false ? ", and the owner does not live there" : ""}. The owner of record is not always who manages the building or handles repairs.` });
  else if (np.ownerOfRecord?.note) out.push({ topic: "owner", state: "records_found", text: `${np.ownerOfRecord.note}. Ask who owns and manages this particular unit.` });
  const rs = ev.records?.rentsmart;
  if (rs && match !== "none") {
    if (rs.total > 0) {
      const t = rs.byType ?? {};
      const housing = (t.housingViolations ?? 0) + (t.buildingViolations ?? 0);
      const parts = [housing ? `${housing} housing or building violation${housing === 1 ? "" : "s"}` : null, t.enforcementViolations ? `${t.enforcementViolations} enforcement ticket${t.enforcementViolations === 1 ? "" : "s"} (mostly trash and sidewalk)` : null, (t.housingComplaints ?? 0) + (t.sanitationRequests ?? 0) + (t.civicMaintenanceRequests ?? 0) ? `${(t.housingComplaints ?? 0) + (t.sanitationRequests ?? 0) + (t.civicMaintenanceRequests ?? 0)} complaint or service request(s)` : null].filter(Boolean);
      out.push({ topic: "records", state: rs.state, text: `City records show ${rs.total} report${rs.total === 1 ? "" : "s"} for this parcel between ${rs.earliestDate} and ${rs.latestDate}: ${parts.join(", ")}. A report is not a repair status; the City file does not say whether each was fixed.${unverified(rs.state) ? " The match is approximate, so these may belong to a neighbour." : ""}` });
    } else out.push({ topic: "records", state: rs.state, text: "The City's RentSmart file has no report for this parcel in its period. That is a good sign, not proof of condition: problems nobody reported do not appear." });
  }
  const fr = ev.fairRent;
  if (fr?.hudSafmr) out.push({ topic: "price", state: fr.state, text: `HUD's fair-market benchmark for a ${ev.beds === 0 ? "studio" : ev.beds + "-bedroom"} in ZIP ${fr.zip} is ${money(fr.hudSafmr)}. This asking rent of ${money(ev.rent)} is ${fr.deltaPct === 0 ? "the same" : Math.abs(fr.deltaPct) + "% " + (fr.deltaPct < 0 ? "below" : "above")}. The benchmark is a ZIP-wide figure, not an appraisal of this home.` });
  const pa = ev.ratings?.priceAreaBenchmark;
  if (pa?.medianRent) out.push({ topic: "price", state: pa.state, text: `Among ${pa.basis.replace(/^vs /, "")} advertised in the same month, the middle rent was ${money(pa.medianRent)}.` });
  if (ev.availability?.note) out.push({ topic: "availability", state: "not_verified", text: ev.availability.note });
  for (const f of ev.flags ?? []) out.push({ topic: "flag", state: unverified(rs?.state) ? "not_verified" : "records_found", text: `Flag: ${f.evidence}. ${f.note}` });
  return plainAll(out);
}

/**
 * @summary The personalised review: compares what the renter said with one listing's evidence.
 * Syntax: reviewListing(persona, evidence) → { headline, basedOn, fits[], basics[], unknowns[],
 *   questions[], disclaimer, generatedBy }. A fit has verdict match | mismatch | mixed | unknown.
 * Logic: one check per thing the renter actually stated (budget, bedrooms, destination and
 *   commute limit, area, and each priority above 0). Thresholds are simple and written out in
 *   the sentence itself, so the renter can disagree with them. Unknown evidence yields an
 *   "unknown" fit and a question to ask; it never counts for or against the home.
 * Connection: src/data/persona.ts → the AI review panel. buildModelPacket() wraps the same
 *   output for a future language-model endpoint.
 */
export function reviewListing(persona, ev) {
  const p = persona ?? emptyPersona();
  const fits = [];
  const unknowns = [];
  const questions = [];
  const r = ev.ratings ?? {};
  const want = (k) => p.priorities[k] > 0;
  const must = (k) => (p.priorities[k] === 2 ? " You marked this a must-have." : "");

  if (p.budget) {
    const d = ev.rent - p.budget;
    fits.push(d <= 0 ? fit("budget", "match", `At ${money(ev.rent)} a month this is ${d === 0 ? "exactly at" : money(-d) + " under"} your ${money(p.budget)} budget.`, "MAPC listing") : fit("budget", "mismatch", `At ${money(ev.rent)} a month this is ${money(d)} over your ${money(p.budget)} budget.`, "MAPC listing"));
  }
  if (p.beds !== null) fits.push(ev.beds === p.beds ? fit("beds", "match", `It has the ${p.beds === 0 ? "studio layout" : p.beds + " bedroom" + (p.beds === 1 ? "" : "s")} you asked for.`, "MAPC listing") : fit("beds", "mismatch", `You asked for ${p.beds === 0 ? "a studio" : p.beds + " bedroom" + (p.beds === 1 ? "" : "s")}; this is ${ev.beds === 0 ? "a studio" : "a " + ev.beds + "-bedroom"}.`, "MAPC listing"));
  if (p.areas.length) fits.push(p.areas.includes(ev.neighborhood) ? fit("area", "match", `It is in ${ev.neighborhood}, one of the areas you picked.`) : fit("area", "mismatch", `You picked ${p.areas.join(" or ")}; this home is in ${ev.neighborhood}.`));

  if (p.destination) {
    const d = ev.commute?.destinations?.[p.destination];
    const leg = d?.[p.commuteMode];
    const name = DESTINATIONS[p.destination];
    const how = p.commuteMode === "bike" ? "bike ride" : "walk";
    if (leg) {
      const limit = p.maxCommuteMin ?? (p.commuteMode === "bike" ? 20 : 25);
      const other = p.commuteMode === "bike" ? d.walk : d.bike;
      const extra = other ? ` (${other.min} min ${p.commuteMode === "bike" ? "on foot" : "by bike"})` : "";
      const said = p.maxCommuteMin ? `your ${p.maxCommuteMin}-minute limit` : `a ${limit}-minute ${how}, a common comfort limit`;
      fits.push(fit("commute", leg.min <= limit ? "match" : "mismatch", `You said you want to be close to ${name}. This home is about a ${leg.min}-minute ${how} away${extra}, which is ${leg.min <= limit ? "within" : "over"} ${said}${caveat(d.state)}. Bus and subway times are not available yet.`, "OpenStreetMap routing"));
    } else {
      fits.push(fit("commute", "unknown", `We could not route this home to ${name}.`));
      questions.push(`How long does it take to get to ${name} from the front door?`);
    }
  } else if (want("commute") && ev.commute?.routedMin != null) fits.push(fit("commute", "unknown", `You care about commute but have not picked a destination. For reference it is a ${ev.commute.routedMin}-minute walk to ${ev.commute.destination}.`, "OpenStreetMap routing"));

  if (want("quiet")) {
    const q = r.quiet;
    const road = ev.nearby?.majorRoad;
    const noise = ev.nearby?.noiseReports;
    if (q?.score != null) {
      const detail = `${road?.distM != null ? `it is ${road.distM} m from ${road.name ?? "the nearest major road"} (${road.kind})` : "road distance is unknown"}${noise?.value != null ? ` and ${noise.value} noise report${noise.value === 1 ? " was" : "s were"} filed within ${noise.radiusM} m in ${noise.window}` : ""}`;
      fits.push(fit("quiet", q.score >= 7 ? "match" : q.score <= 4 ? "mismatch" : "mixed", `You said you want a quiet place.${must("quiet")} This home ranks ${q.score}/10 for quiet, estimated from road distance and nearby noise reports: ${detail}. That is an estimate, not a sound measurement${ev.parcel?.match === "none" ? ", and this listing's pin is approximate" : ""}; visit in the evening to check.`, "MassDOT roads, 311 and police noise reports"));
      questions.push("Which way do the bedroom windows face, and how loud is it at night and on weekends?");
    } else unknowns.push("How quiet the street is.");
  }
  if (want("safety")) {
    const s = r.safety;
    const sc = ev.safetyContext;
    if (s?.score != null && sc?.per1000) fits.push(fit("safety", s.score >= 7 ? "match" : s.score <= 4 ? "mismatch" : "mixed", `You said neighbourhood safety matters.${must("safety")} ${ev.neighborhood} had ${sc.per1000.violentPlusProperty} police-reported violent or property incidents per 1,000 residents (${sc.window})${sc.vsCityMedian ? `, ${sc.vsCityMedian < 0.95 ? "below" : sc.vsCityMedian > 1.05 ? "above" : "about the same as"} the middle Boston neighbourhood` : ""}; that ranks ${s.score}/10. This describes the whole neighbourhood, not this street or building, and busy shopping areas look worse per resident than they feel. The score is provisional.`, "Boston Police incident reports"));
    else unknowns.push(`Police-report context for ${ev.neighborhood}${s?.note ? " (" + s.note + ")" : ""}.`);
  }
  if (want("maintenance")) {
    const m = r.maintenance;
    if (m?.score != null) fits.push(fit("maintenance", m.score >= 7 ? "match" : m.score <= 4 ? "mismatch" : "mixed", `You want a well-kept building.${must("maintenance")} It ranks ${m.score}/10: ${m.basis}${unverified(m.state) ? " (approximate building match)" : ""}. A violation record is a report, not a repair status.`, "City of Boston RentSmart"));
    else if ((ev.parcel?.match ?? "none") === "none") {
      unknowns.push("The building's violation history (no building is matched to this listing).");
      questions.push("What is the exact address? With it you can look up the building's City records.");
    } else {
      // A building IS matched but has no upkeep rank: too few buildings of its tax type nearby to
      // compare it with (60 shown listings, all on parcels the tax record does not class as a
      // home: a garage, a store, an exempt building). Saying "no building is matched" here
      // contradicted the records list above it.
      const type = ev.nearestParcel?.buildingType?.value;
      unknowns.push(`How this building's record compares with similar buildings: there are too few${type ? ` of its tax type (${type})` : " like it"} nearby to rank it.`);
      questions.push("What is the exact address and unit? With it you can check that the City records above are for the right building.");
    }
  }
  if (want("price") && !p.budget) {
    const a = r.priceAreaBenchmark;
    if (a?.score != null) fits.push(fit("price", a.score >= 7 ? "match" : a.score <= 4 ? "mismatch" : "mixed", `You want lower rent. This one ranks ${a.score}/10 on price ${a.basis} (10 is the cheapest)${ev.fairRent?.deltaPct != null ? `, and is ${Math.abs(ev.fairRent.deltaPct)}% ${ev.fairRent.deltaPct < 0 ? "below" : "above"} HUD's fair-rent benchmark` : ""}.`, "MAPC listings, HUD"));
  }
  if (want("transit")) {
    const t = ev.nearby?.tStop;
    if (t?.walkMin != null) fits.push(fit("transit", t.walkMin <= 10 ? "match" : "mismatch", `You want a T stop nearby.${must("transit")} ${t.name} is a ${t.walkMin}-minute walk (${t.distM} m)${caveat(t.state)}.`, "MBTA, OpenStreetMap routing"));
    else unknowns.push("Walking time to the nearest T stop.");
  }
  if (want("parks")) {
    const k = ev.nearby?.park;
    if (k?.distM != null) fits.push(fit("parks", k.distM <= 500 ? "match" : "mismatch", `You want a park nearby.${must("parks")} ${k.name} is about ${k.distM} m away in a straight line${caveat(k.state)}.`, "City of Boston Open Space"));
    else unknowns.push("Distance to the nearest park.");
  }
  if (want("dailyLife")) {
    const d = r.dailyLife;
    if (d?.score != null) fits.push(fit("dailyLife", d.score >= 7 ? "match" : d.score <= 4 ? "mismatch" : "mixed", `You want cafes and shops close by.${must("dailyLife")} We count ${d.basis}; that ranks ${d.score}/10 among listings${ev.nearby?.grocery?.name ? `. The nearest grocery is ${ev.nearby.grocery.name}, ${ev.nearby.grocery.distM} m away` : ""}.`, "OpenStreetMap"));
    else unknowns.push(`Cafes and shops near this home (${ev.neighborhood} is not mapped for this yet).`);
  }

  const basics = explainListing(ev);
  if (ev.nearestParcel?.heating && ev.nearestParcel.heating.value === null) unknowns.push("Heating type and who pays for heat.");
  unknowns.push("Whether it is still available, the number of bathrooms, fees and the deposit.");
  questions.push("Is it still available, and what are the total move-in costs (first, last, deposit, broker fee)?");
  if ((ev.flags ?? []).length) questions.push("City records show past violations on this parcel. What was fixed, and when?");
  if (ev.nearestParcel?.ownerOfRecord?.value) questions.push("Who manages the building day to day, and how do tenants report a repair?");

  const yes = fits.filter((f) => f.verdict === "match").length;
  const no = fits.filter((f) => f.verdict === "mismatch");
  const stated = fits.length;
  const mustMiss = no.filter((f) => p.priorities[f.topic] === 2 || f.topic === "budget");
  const headline = !stated
    ? "Tell us what matters to you (budget, where you need to be, quiet, and so on) and this review will compare this home against it."
    : `Of the ${stated} thing${stated === 1 ? "" : "s"} you told us, this home matches ${yes}${no.length ? ` and misses ${no.length} (${no.map((f) => f.topic).join(", ")})` : ""}${mustMiss.length ? ". It misses something you marked essential" : ""}.`;
  return { headline: plainDates(headline), basedOn: describePersona(p), fits: plainAll(fits), basics, unknowns: plainAll([...new Set(unknowns)]), questions: plainAll([...new Set(questions)]), disclaimer: DISCLAIMER, generatedBy: "rules", schemaVersion: 1 };
}

/**
 * @summary The three questions to ask before touring, written by rules from one listing's records.
 * Syntax: `open` is the matched building's open building-code violations (a number, 0 if none).
 * Logic (brief 13 PR 3): open violations come first, as a question about their status (a record
 *   is not a repair status, so NestQ asks rather than says); then the records' own questions from
 *   reviewListing() with an empty persona (address, availability and move-in costs, past
 *   violations, who manages the building). Three at most.
 * Connection: the tour box's first points in the browser (src/data/boxRules.ts) and the text
 *   "Dig deeper" shows without an AI box (backend/ai-boxes.mjs); the same list in both.
 */
export function tourQuestions(ev, open) {
  const first = open > 0 ? [`The City lists ${open} open building-code violation${open === 1 ? "" : "s"} for this building. What is their status?`] : [];
  return [...first, ...reviewListing(emptyPersona(), ev).questions].slice(0, 3);
}

/**
 * @summary Everything a language model would need to reword the review, and nothing more.
 * Syntax: returns { system, user, packet }; `packet` is plain JSON under ~2 KB per listing.
 * Logic: follows the consultant's guidance: small typed context, ratings come from code, the
 *   model only writes prose, "information, not advice". The model is told to use only the packet
 *   and to keep every "not verified" label. No model is called here.
 * Connection: a future /api/review route (Ved) can send `system` + `user` to a model and cache
 *   the reply per (listing, persona hash, data refresh). Until then the rules text is shown.
 */
export function buildModelPacket(persona, ev) {
  const review = reviewListing(persona, ev);
  const packet = {
    listing: { id: ev.listingId, title: ev.title, rent: ev.rent, beds: ev.beds, neighborhood: ev.neighborhood, observed: plainDates(ev.observedDate), match: ev.parcel?.match },
    renterSaid: review.basedOn,
    checks: review.fits.map(({ topic, verdict, text }) => ({ topic, verdict, text })),
    records: review.basics.map(({ topic, state, text }) => ({ topic, state, text })),
    unknown: review.unknowns,
    questions: review.questions,
  };
  const system = "You rewrite a rental listing review for a student who is new to Boston. Use ONLY the facts in the JSON packet. Do not add facts, numbers, opinions about safety, or advice to rent or not rent. Keep every 'not verified', 'approximate' and 'provisional' label. Scores are ranks out of 10 computed by code; never combine them into one score. Write 120-180 words in plain, friendly language: first what matches what the renter said, then what does not, then what is unknown, then two or three questions to ask. End with: '" + DISCLAIMER + "'";
  return { system, user: JSON.stringify(packet), packet, fallback: review };
}

/* ============================================================================================
 * The learning persona (brief 12, part B): what the visitor DID, scored in points.
 * "Points" are plain numbers added up by this file. They are not model weights, and no model
 * ever sees them: a model is only ever given the resulting persona facts ("2 bedrooms, guessed").
 * ========================================================================================== */

/**
 * @summary How many points each kind of activity is worth, and the rules for turning points into a guess.
 * Syntax: frozen objects of plain numbers, exported so tests and the panel read the same values.
 * Logic: saving a home says a lot, comparing a fair amount, opening one a little, glancing at one
 *   almost nothing. Staying 30 seconds on a listing adds 1 point, 90 seconds or more adds 2.
 *   Points halve every 7 days, so last week's browsing counts half as much as today's. A guess
 *   is made only when one value has at least 5 points AND at least 40% of all the points for
 *   that question; otherwise NestQ says nothing.
 * Connection: observePersona() below; the panel explains these in words (PersonaPanel.tsx).
 */
export const POINTS = Object.freeze({ shortlist: 5, compare: 3, open: 1, dwell: 1, mapArea: 0.5, hover: 0.1 });
/** Syntax: points rounded to one decimal, then compared with the minimum. Logic: fading is
 * continuous, so a home saved a minute ago is worth 4.9999 points, not 5. Without rounding, the
 * one action that is meant to be enough for a guess (saving a home) never was. With it, a single
 * save supports a guess for about two hours; after that it takes more activity.
 * Connection: observePersona() below. */
const enough = (points) => Math.round(points * 10) / 10 >= POINT_RULES.guessMinPoints;
export const POINT_RULES = Object.freeze({ halfLifeDays: 7, guessMinPoints: 5, guessMinShare: 0.4, budgetStep: 50, budgetChange: 200, maxEvents: 200, dwellSeconds: [30, 90] });
export const EVENT_TYPES = Object.freeze(["open", "shortlist", "unshortlist", "compare", "dwell", "mapArea", "hover"]);

/**
 * @summary Checks one activity event and returns a clean copy, or null if it is not usable.
 * Syntax: event = { type, listingId?, area?, beds?, rent?, seconds?, at }. Only known keys are
 *   copied; strings are length-limited; numbers must be finite and in a sane range.
 * Logic: the event carries the listing's area, bedroom count and asking rent as the page showed
 *   them, so the persona can be worked out without a database. An event with no time, an unknown
 *   type, or neither a listing nor an area is dropped. The same check runs in the browser and on
 *   the server, so a hand-made request cannot store anything else.
 * Connection: applyEvent() below; backend/ai-routes.mjs POST /api/ai/events.
 */
export function cleanEvent(raw) {
  if (!raw || typeof raw !== "object" || !EVENT_TYPES.includes(raw.type)) return null;
  const at = typeof raw.at === "string" && raw.at.length <= 30 && Number.isFinite(Date.parse(raw.at)) ? new Date(Date.parse(raw.at)).toISOString() : null;
  if (!at) return null;
  const listingId = typeof raw.listingId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(raw.listingId) ? raw.listingId : null;
  const area = typeof raw.area === "string" && raw.area.trim() && raw.area.length <= 40 ? raw.area.trim() : null;
  if (raw.type === "mapArea" ? !area : !listingId) return null;
  const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
  const out = { type: raw.type, listingId: raw.type === "mapArea" ? null : listingId, area, beds: int(raw.beds, 0, 10), rent: int(raw.rent, 1, 50000), at };
  if (raw.type === "dwell") {
    out.seconds = int(Math.round(Number(raw.seconds)), 1, 3600);
    if (out.seconds === null || out.seconds < POINT_RULES.dwellSeconds[0]) return null;
  }
  return out;
}

/**
 * @summary Adds one activity event to a persona and returns a NEW persona.
 * Syntax: spread copies; `.slice(-200)` keeps the newest 200 events.
 * Logic: an unusable event changes nothing. Nothing is scored here; scoring happens when the
 *   persona is read, so fading always uses the current time.
 * Connection: src/data/persona.ts recordEvent(), called by App.tsx when a home is opened, saved,
 *   compared or read for a while.
 */
export function applyEvent(persona, raw) {
  const event = cleanEvent(raw);
  if (!event) return persona;
  // Opening, comparing or glancing at the same home again within 30 minutes is one visit, not
  // several: without this, flipping back and forth would pile up points.
  const repeat = ["open", "compare", "hover", "mapArea"].includes(event.type) && (persona.events ?? []).some((e) => e.type === event.type && e.listingId === event.listingId && e.area === event.area && Math.abs(Date.parse(event.at) - Date.parse(e.at)) < 30 * 60000);
  if (repeat) return persona;
  return { ...persona, events: [...(persona.events ?? []), event].slice(-POINT_RULES.maxEvents) };
}

/**
 * @summary The points one event is worth at time `now` (0 for an event from the future or one that scores nothing).
 * Syntax: `0.5 ** (ageDays / 7)` is the fading: 1 today, 0.5 after 7 days, 0.25 after 14.
 * Logic: `now` is passed in (never read from the clock here) so the same inputs always give the
 *   same answer, which is what makes this testable.
 * Connection: observePersona().
 */
export function eventPoints(event, now) {
  const ageDays = (Date.parse(now) - Date.parse(event.at)) / 86400000;
  if (!Number.isFinite(ageDays) || ageDays < 0) return 0;
  const base = event.type === "dwell" ? (event.seconds >= POINT_RULES.dwellSeconds[1] ? 2 : 1) * POINTS.dwell : (POINTS[event.type] ?? 0);
  return base * 0.5 ** (ageDays / POINT_RULES.halfLifeDays);
}

/**
 * @summary Adds up the points and returns what NestQ may guess: favourite area, bedrooms, budget.
 * Syntax: returns { points: { area: {name: pts}, beds: {n: pts}, total }, guesses: { area, beds,
 *   budget }, shortlist: [ids], counts }. A guess is { value, points, share } or null.
 * Logic: 1) a home saved and later removed gives no shortlist points (the newest of the two
 *   events decides); 2) points are summed per area and per bedroom count; 3) a guess needs 5
 *   points and a 40% share (see POINT_RULES); 4) the budget guess is the points-weighted middle
 *   asking rent of the homes the visitor engaged with, rounded to $50, and needs 5 points too.
 *   The result is a guess about the visitor, never a fact about a home.
 * Connection: personaFacts() and personaItems() below.
 */
export function observePersona(events, now) {
  const list = (events ?? []).map(cleanEvent).filter(Boolean).sort((a, b) => a.at.localeCompare(b.at));
  // Latest save/remove per listing decides whether it is on the shortlist now.
  const savedNow = new Map();
  for (const e of list) if (e.type === "shortlist" || e.type === "unshortlist") savedNow.set(e.listingId, e.type === "shortlist" ? e.at : null);
  const area = {}, beds = {}, rents = [];
  let total = 0;
  // Distinct homes (or areas) per kind of activity, for the "guessed from…" sentence.
  const seenIds = { shortlist: new Set(), compare: new Set(), open: new Set(), dwell: new Set(), mapArea: new Set(), hover: new Set() };
  for (const e of list) {
    if (e.type === "unshortlist") continue;
    // Only the save that is still in force scores; earlier saves of a removed home do not.
    if (e.type === "shortlist" && savedNow.get(e.listingId) !== e.at) continue;
    const pts = eventPoints(e, now);
    if (pts <= 0) continue;
    seenIds[e.type].add(e.listingId ?? e.area);
    total += pts;
    if (e.area) area[e.area] = (area[e.area] ?? 0) + pts;
    if (e.type !== "mapArea") {
      if (e.beds !== null) beds[e.beds] = (beds[e.beds] ?? 0) + pts;
      if (e.rent !== null) rents.push([e.rent, pts]);
    }
  }
  const top = (table) => {
    const entries = Object.entries(table).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const sum = entries.reduce((n, [, v]) => n + v, 0);
    if (!entries.length || enough(entries[0][1]) === false || entries[0][1] / sum < POINT_RULES.guessMinShare) return null;
    return { value: entries[0][0], points: Math.round(entries[0][1] * 10) / 10, share: Math.round((entries[0][1] / sum) * 100) / 100 };
  };
  const bedsTop = top(beds);
  const rentPoints = rents.reduce((n, [, p]) => n + p, 0);
  let budget = null;
  if (enough(rentPoints)) {
    rents.sort((a, b) => a[0] - b[0]);
    let run = 0;
    for (const [rent, pts] of rents) {
      run += pts;
      if (run >= rentPoints / 2) {
        budget = { value: Math.round(rent / POINT_RULES.budgetStep) * POINT_RULES.budgetStep, points: Math.round(rentPoints * 10) / 10, share: 1 };
        break;
      }
    }
  }
  return {
    points: { area, beds, total },
    guesses: { area: top(area), beds: bedsTop ? { ...bedsTop, value: Number(bedsTop.value) } : null, budget },
    shortlist: [...savedNow].filter(([, at]) => at).map(([id]) => id).sort(),
    counts: Object.fromEntries(Object.entries(seenIds).map(([k, set]) => [k, set.size])),
  };
}

/** Syntax: the three questions NestQ may guess. Logic: a guess is offered only where the visitor
 * stated nothing and has not removed that guess. Connection: personaFacts(), personaItems(). */
const statedHas = { area: (p) => p.areas.length > 0, beds: (p) => p.beds !== null, budget: (p) => p.budget !== null };

/**
 * @summary The facts about a persona that matter for "has anything meaningful changed?".
 * Syntax: returns { stated, shortlist, guesses: { area, beds, budget }, topPriorities } with
 *   plain values only (no points, no timestamps), so two results can be compared directly.
 * Logic: stated answers always win: a guess appears only for a question the visitor left open
 *   and has not dismissed. `topPriorities` is the three highest stated priorities, must-haves
 *   first. This is also all a model is ever told about the visitor.
 * Connection: meaningfulChange() below; the review route (later PR) hashes this to reuse a saved
 *   review for the same listing and the same persona.
 */
export function personaFacts(persona, now) {
  const p = { ...emptyPersona(), ...(persona ?? {}) };
  const seen = observePersona(p.events, now);
  const guess = (key) => (statedHas[key](p) || (p.dismissed ?? []).includes(key) ? null : (seen.guesses[key]?.value ?? null));
  return {
    stated: { budget: p.budget, beds: p.beds, destination: p.destination, commuteMode: p.destination ? p.commuteMode : null, maxCommuteMin: p.maxCommuteMin, areas: [...p.areas].sort(), moveIn: p.moveIn, priorities: Object.fromEntries(PRIORITIES.map((k) => [k, p.priorities?.[k] ?? 0])), paragraph: p.paragraph ?? null },
    shortlist: seen.shortlist,
    guesses: { area: guess("area"), beds: guess("beds"), budget: guess("budget") },
    topPriorities: PRIORITIES.filter((k) => (p.priorities?.[k] ?? 0) > 0).sort((a, b) => p.priorities[b] - p.priorities[a]).slice(0, 3),
  };
}

/**
 * @summary Why a saved review is out of date, as a list of reasons; empty means "keep it".
 * Syntax: takes two personaFacts() results. JSON.stringify compares small plain objects.
 * Logic (brief 12, part C): a review may refresh only when 1) anything the visitor stated
 *   changed, 2) a home was added to or removed from the shortlist, or 3) a guess flipped a
 *   headline fact: favourite area, bedroom count, the budget guess by $200 or more, or the order
 *   of the top three priorities. One click, a hover or a scroll never changes any of these on
 *   its own, so it never refreshes a review.
 * Connection: the review card (later PR) calls this before offering "Update review".
 */
export function meaningfulChange(before, after) {
  const reasons = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(before.stated, after.stated)) reasons.push("stated");
  if (!same(before.shortlist, after.shortlist)) reasons.push("shortlist");
  if (before.guesses.area !== after.guesses.area) reasons.push("guess:area");
  if (before.guesses.beds !== after.guesses.beds) reasons.push("guess:beds");
  const b0 = before.guesses.budget, b1 = after.guesses.budget;
  if ((b0 === null) !== (b1 === null) || (b0 !== null && Math.abs(b0 - b1) >= POINT_RULES.budgetChange)) reasons.push("guess:budget");
  if (!same(before.topPriorities, after.topPriorities)) reasons.push("priorities");
  return reasons;
}

const PRIORITY_LABEL = { price: "Lower rent", commute: "A short commute", quiet: "A quiet street", safety: "Neighbourhood safety", maintenance: "A well-kept building", dailyLife: "Cafes and shops nearby", transit: "A T stop nearby", parks: "A park nearby" };
const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");

/**
 * @summary The list shown in "What NestQ thinks you want": each item, where it came from, how to remove it.
 * Syntax: returns [{ key, label, source: "said" | "guessed", because }]. `key` is what
 *   removeItem() takes ("budget", "priority:quiet", "guess:area"…).
 * Logic: stated items first, in a fixed order, then guesses. A guess says in words what it was
 *   guessed from ("guessed from 2 homes you saved and 3 you opened"); points are never shown as
 *   a score of the visitor.
 * Connection: src/components/PersonaPanel.tsx renders this list; removeItem() below removes one.
 */
export function personaItems(persona, now) {
  const p = { ...emptyPersona(), ...(persona ?? {}) };
  const seen = observePersona(p.events, now);
  const facts = personaFacts(p, now);
  const items = [];
  const said = (key, label) => items.push({ key, label, source: "said", because: "You said" });
  if (p.areas.length) said("areas", "Area: " + p.areas.join(" or "));
  if (p.budget !== null) said("budget", "Budget: up to $" + p.budget.toLocaleString("en-US") + " a month");
  if (p.beds !== null) said("beds", p.beds === 0 ? "Size: studio" : "Size: " + plural(p.beds, "bedroom"));
  if (p.destination) said("destination", "Close to " + DESTINATIONS[p.destination] + (p.commuteMode === "bike" ? " by bike" : " on foot"));
  if (p.maxCommuteMin !== null) said("maxCommuteMin", "Commute: " + p.maxCommuteMin + " minutes at most");
  if (p.moveIn) said("moveIn", "Move-in: " + p.moveIn);
  for (const k of PRIORITIES) if ((p.priorities?.[k] ?? 0) > 0) said("priority:" + k, PRIORITY_LABEL[k] + (p.priorities[k] === 2 ? " (must-have)" : ""));
  const c = seen.counts;
  const from = [c.shortlist ? plural(c.shortlist, "home") + " you saved" : null, c.compare ? plural(c.compare, "home") + " you compared" : null, c.open ? plural(c.open, "home") + " you opened" : null, c.mapArea ? plural(c.mapArea, "area") + " you looked at" : null].filter(Boolean);
  const because = "Guessed from " + (from.length > 1 ? from.slice(0, -1).join(", ") + " and " + from.at(-1) : from[0] ?? "your browsing");
  if (facts.guesses.area !== null) items.push({ key: "guess:area", label: "Area: " + facts.guesses.area, source: "guessed", because });
  if (facts.guesses.budget !== null) items.push({ key: "guess:budget", label: "Budget: around $" + facts.guesses.budget.toLocaleString("en-US") + " a month", source: "guessed", because });
  if (facts.guesses.beds !== null) items.push({ key: "guess:beds", label: facts.guesses.beds === 0 ? "Size: studio" : "Size: " + plural(facts.guesses.beds, "bedroom"), source: "guessed", because });
  return items;
}

/**
 * @summary Removes one item from a persona and returns a NEW persona.
 * Syntax: `key` is an item key from personaItems(). A stated key clears that field; a
 *   "guess:<name>" key is added to `dismissed`.
 * Logic: a removed guess stays removed until the visitor resets, however much they browse.
 *   Removing a stated answer may let a guess for the same question appear, which is correct:
 *   the panel then shows it as a guess, with its own remove button.
 * Connection: PersonaPanel.tsx → src/data/persona.ts removePersonaItem().
 */
export function removeItem(persona, key) {
  const p = { ...persona, priorities: { ...persona.priorities }, dismissed: [...(persona.dismissed ?? [])] };
  if (key.startsWith("guess:")) {
    const name = key.slice(6);
    if (name in statedHas && !p.dismissed.includes(name)) p.dismissed.push(name);
  } else if (key.startsWith("priority:")) {
    if (PRIORITIES.includes(key.slice(9))) p.priorities[key.slice(9)] = 0;
  } else if (key === "areas") p.areas = [];
  else if (key === "destination") p.destination = null;
  else if (["budget", "beds", "maxCommuteMin", "moveIn", "paragraph"].includes(key)) p[key] = null;
  else return persona;
  return p;
}

/**
 * @summary A clean copy of a persona's stated part, safe to store: known fields only, in range.
 * Syntax: starts from emptyPersona() and copies each field through a check; anything unknown,
 *   out of range or of the wrong type is left at its empty value. Events and the signal log are
 *   not included (events are stored separately).
 * Logic: the persona arrives from a browser, so nothing in it is trusted as it stands. The
 *   paragraph is kept as the visitor's own words (at most 1,000 characters) and treated as data.
 * Connection: backend/ai-routes.mjs stores the result in persona_snapshots.
 */
export function cleanPersona(raw) {
  const p = emptyPersona();
  if (!raw || typeof raw !== "object") return p;
  const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
  p.budget = int(raw.budget, 1, 50000);
  p.beds = int(raw.beds, 0, 10);
  p.destination = typeof raw.destination === "string" && Object.hasOwn(DESTINATIONS, raw.destination) ? raw.destination : null;
  p.commuteMode = raw.commuteMode === "bike" ? "bike" : "walk";
  p.maxCommuteMin = int(raw.maxCommuteMin, 1, 180);
  p.areas = Array.isArray(raw.areas) ? raw.areas.filter((a) => typeof a === "string" && a.trim() && a.length <= 40).slice(0, 8) : [];
  p.moveIn = typeof raw.moveIn === "string" && raw.moveIn.length <= 20 ? raw.moveIn || null : null;
  for (const k of PRIORITIES) p.priorities[k] = clampPriority(raw.priorities?.[k]);
  p.dismissed = Array.isArray(raw.dismissed) ? ["area", "beds", "budget"].filter((k) => raw.dismissed.includes(k)) : [];
  p.paragraph = typeof raw.paragraph === "string" ? raw.paragraph.trim().slice(0, 1000) || null : null;
  return p;
}
