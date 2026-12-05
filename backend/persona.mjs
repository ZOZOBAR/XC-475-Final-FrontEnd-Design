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
  if (signal?.type === "freeText") set(parseFreeText(signal.text));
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
  if (np.ownerOfRecord?.value) out.push({ topic: "owner", state: "records_found", text: `The tax record lists ${np.ownerOfRecord.value} as owner${np.ownerOccupied?.value === true ? ", and marks the building owner-occupied" : np.ownerOccupied?.value === false ? ", and the owner does not live there" : ""}. The owner of record is not always who manages the building or handles repairs.` });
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
  return out;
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
      fits.push(fit("quiet", q.score >= 7 ? "match" : q.score <= 4 ? "mismatch" : "mixed", `You said you want a quiet place.${must("quiet")} This home ranks ${q.score}/10 on our quiet proxy: ${detail}. That is a proxy, not a sound measurement${ev.parcel?.match === "none" ? ", and this listing's pin is approximate" : ""}; visit in the evening to check.`, "MassDOT roads, 311 and police noise reports"));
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
    else {
      unknowns.push("The building's violation history (no building is matched to this listing).");
      questions.push("What is the exact address? With it you can look up the building's City records.");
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
  return { headline, basedOn: describePersona(p), fits, basics, unknowns: [...new Set(unknowns)], questions: [...new Set(questions)], disclaimer: DISCLAIMER, generatedBy: "rules", schemaVersion: 1 };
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
    listing: { id: ev.listingId, title: ev.title, rent: ev.rent, beds: ev.beds, neighborhood: ev.neighborhood, observed: ev.observedDate, match: ev.parcel?.match },
    renterSaid: review.basedOn,
    checks: review.fits.map(({ topic, verdict, text }) => ({ topic, verdict, text })),
    records: review.basics.map(({ topic, state, text }) => ({ topic, state, text })),
    unknown: review.unknowns,
    questions: review.questions,
  };
  const system = "You rewrite a rental listing review for a student who is new to Boston. Use ONLY the facts in the JSON packet. Do not add facts, numbers, opinions about safety, or advice to rent or not rent. Keep every 'not verified', 'approximate' and 'provisional' label. Scores are ranks out of 10 computed by code; never combine them into one score. Write 120-180 words in plain, friendly language: first what matches what the renter said, then what does not, then what is unknown, then two or three questions to ask. End with: '" + DISCLAIMER + "'";
  return { system, user: JSON.stringify(packet), packet, fallback: review };
}
