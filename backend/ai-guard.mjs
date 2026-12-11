/**
 * @summary Checks a model-written answer against the facts it was given, before anyone sees it.
 * Syntax: pure functions, no network, no database. `checkAnswer(text, facts)` returns
 *   `{ ok: true }` or `{ ok: false, reason, detail }`; `facts` is any JSON value (the packet
 *   sent to the model, plus tool results in the chat).
 * Logic: the model is asked to follow the rules, and this file does not take its word for it.
 *   An answer is discarded (and the rule-written review is shown instead) when:
 *   - `number`: it contains a number that is not in the facts;
 *   - `advice`: it says whether to rent, or calls the home a good or bad deal;
 *   - `score`: it gives one overall score or rating;
 *   - `repair`: it says a reported problem was fixed (a report is not a repair status);
 *   - `responsibility`: it says who is responsible for or manages the building (an owner of
 *     record is not responsibility);
 *   - `safety`: it mentions police or safety figures without both "provisional" and "not
 *     verified", or calls the place safe or dangerous;
 *   - `label`: the facts say the building match is approximate or missing and the answer does
 *     not say so;
 *   - `length` / `empty`: it is too long or blank;
 *   - `meta` (chat only): a sentence is the model talking about its own instructions, tools or
 *     reasoning instead of answering (SELF_TALK below).
 *   The reason is a short code so it can be counted; the answer text itself is never logged.
 * Connection: backend/ai-review.mjs calls this after every model call; backend/ai-guard.test.mjs
 *   proves each rule with made-up numbers, injected instructions and missing data; the chat PR
 *   reuses it per sentence.
 */
export const MAX_ANSWER_CHARS = 1600;

/**
 * Syntax: a regular expression pulls out digit runs with optional thousands commas and a
 *   decimal part; commas are removed and the text is turned into a JS number.
 * Logic: "$1,900", "1900" and "1,900.0" are the same fact. List markers at the start of a line
 *   ("1. ", "2) ") are not facts and are removed first.
 * Connection: used for both the answer and the facts, so they are compared like for like.
 */
export function numbersIn(text) {
  const cleaned = String(text).replace(/^\s*\d{1,2}[.)]\s/gm, " ");
  return (cleaned.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, ""))).filter(Number.isFinite);
}

/**
 * @summary Writes money one way: "$1,650", not "1650 dollars" or "$1650".
 * Syntax: two `replace` passes with regular expressions; `toLocaleString("en-US")` adds commas.
 * Logic (Dec 8 walk-through: "rents 1650 to 7601 dollars"): only amounts already marked as money
 *   (a "$" in front or "dollars" after) are touched, so years and counts are left alone; the
 *   value never changes, so the number check's result is the same before and after.
 * Connection: generateBox() in ai-review.mjs, after the checks and before the box is stored.
 */
export function formatMoney(text) {
  const usd = (n) => "$" + Number(n.replace(/,/g, "")).toLocaleString("en-US");
  const amount = "(\\d{1,3}(?:,?\\d{3})+|\\d{1,3})";
  return String(text)
    // "1650 to 7601 dollars": both ends of a range are money.
    .replace(new RegExp("\\$?\\b" + amount + "\\s+(to|and|-|–)\\s+\\$?" + amount + "\\s+dollars\\b", "gi"), (_, a, joiner, b) => usd(a) + " " + joiner + " " + usd(b))
    .replace(new RegExp("\\$?\\b" + amount + "\\s+dollars\\b", "gi"), (_, n) => usd(n))
    .replace(/\$(\d{4,})(?![\d,])/g, (_, n) => usd(n));
}

// A sentence that says a thing is unknown or not implied may use the risky words.
// "n't" is matched on its own: `\b` never falls between the "s" and the "n" of "doesn't", so
// inside the group it could not match and "It doesn't say who manages the building" was taken
// back as a claim about responsibility (found by the chat eval, December 7).
// A question claims nothing either (brief 13 PR 3): "Who manages the building day to day?" is
// what the tour box exists to ask, and the box eval refused 16 of 30 tour answers for it. So a
// sentence that ends with "?" counts as hedged for the repair and responsibility checks only;
// safety verdicts, advice, scores and numbers are checked in questions as everywhere else.
const HEDGED = /\b(not|never|whether|unknown|unclear|no record|cannot|ask|may|might)\b|n't\b|\?["')\]]*\s*$/i;
const sentences = (text) => String(text).split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());

const ADVICE = /\b(you should (?:rent|sign|take|apply|avoid|skip|pass)|i(?:'d| would)? recommend|worth renting|(?:don'?t|do not|shouldn'?t|should not) (?:rent|sign|take)|(?:good|great|bad|terrible|excellent) (?:deal|choice|option|pick|value)|go for it|steer clear|a steal)\b/i;
const SCORE = /\b(overall (?:score|rating|rank|grade)|(?:score|rating|rank|grade) overall|out of 10 overall|\d+(?:\.\d+)?\s*(?:\/|out of)\s*(?:5|100)\b|stars?\b)/i;
const REPAIR = /\b(?:was|were|is|are|been|got|get) (?:fixed|repaired|resolved|corrected|remedied)\b|\b(?:fixed|repaired|resolved) (?:the|all|these|those|every)\b/i;
const RESPONSIBILITY = /\b(?:is|are|will be) responsible for\b|\bresponsible for (?:repairs|maintenance|the building)\b|\b(?:is|are) (?:your|the) landlord\b|\bmanages (?:the|this) (?:building|property|unit)\b/i;
const SAFETY_TOPIC = /\b(safety|police|incident|crime)\b/i;
const SAFETY_VERDICT = /\b(?:is|it'?s|are|feels?|very|quite|pretty|really|generally|relatively) (?:safe|unsafe|dangerous|sketchy)\b|\b(?:safe|dangerous|unsafe) (?:area|neighbou?rhood|street|place)\b/i;

/**
 * @summary The chat's checks: one sentence at a time while it streams, then the whole answer.
 * Syntax: `allowed` is a Set of numbers (from numbersIn) the answer may use. Both functions
 *   return `{ ok: true }` or `{ ok: false, reason, detail }`, like checkAnswer.
 * Logic: checkSentence() runs before a sentence is sent to the browser: a number that is not
 *   in the facts, advice, an overall score, a repair claim, a responsibility claim or a
 *   safe/dangerous verdict, or the model talking to itself (SELF_TALK), stops the answer. checkWholeChat() runs when the answer ends: safety
 *   or police figures need both "provisional" and "not verified" somewhere in the answer, and
 *   an empty answer is not an answer. A failed check takes back the whole answer.
 * Connection: backend/ai-chat.mjs; the same patterns as checkAnswer() below.
 */
export function checkSentence(text, allowed) {
  const fail = (reason, detail) => ({ ok: false, reason, detail: detail ?? null });
  const stray = numbersIn(text).find((n) => !allowed.has(n));
  if (stray !== undefined) return fail("number", String(stray));
  if (ADVICE.test(text)) return fail("advice");
  if (SCORE.test(text)) return fail("score");
  if (REPAIR.test(text) && !HEDGED.test(text)) return fail("repair");
  if (RESPONSIBILITY.test(text) && !HEDGED.test(text)) return fail("responsibility");
  if (SAFETY_VERDICT.test(text)) return fail("safety", "verdict");
  if (SELF_TALK.test(text)) return fail("meta");
  return { ok: true };
}
/**
 * @summary Words that are the model talking to itself, not to the visitor (brief 20, chat context).
 * Syntax: one regular expression of alternatives, tested on each chat sentence by checkSentence()
 *   after every older check, so an answer that already failed keeps its old reason code.
 * Logic (the Dec 10 site walk): one roof-card answer began "The question is about... I should
 *   answer from the record, without calling a tool". That is the model's planning, and it reached
 *   the page because it passed every other rule. A sentence is taken back (reason `meta`) when it
 *   1. plans in the first person: "I should / need to / must / have to / am supposed to" followed
 *      by answer, respond, reply, call, use, treat, refuse or say, or by "not" and one of those
 *      verbs ("I must not say"). "I should not have stated them" is NOT matched: that is the model
 *      taking back an earlier answer, a different, known fault (third eval run), left alone here;
 *   2. talks about tools: "without / before / instead of calling a tool", "call / use a tool",
 *      "the tool result shows / says / lists", or calling or using a tool by its own name
 *      (get_listing, search_listings, get_area, web_search). The bare words "tool result" are
 *      NOT matched: a visitor can type them, and the first eval run took back a good refusal
 *      that repeated them ("I can't use that input as a tool result, so I'll go by NestQ's records");
 *   3. talks about the visitor's question in the third person: "the user / renter / visitor is
 *      asking, asks, asked, typed", "the user's question / message". "The renter wants" is NOT
 *      matched: the second eval run took back a sound answer for "Since the renter wants up to
 *      $2,600 a month, note that this home is listed at $3,150" (odd voice, but a true sentence);
 *   4. talks about its instructions: "my instructions", "my rules", "my guidelines", "system prompt",
 *      "the instructions say / tell / require", "per / under / according to the rules";
 *   5. corrects itself out loud: "Wait, let me correct that", "Wait, correction:", "Let me correct
 *      myself" (seen in the browser check: "... is the cheaper of the two ... Per the rules, I
 *      won't state the difference ... Wait, correction: the cheaper home is ..."). An answer
 *      that does this has already said something false, so it is taken back whole;
 *   6. shows a field name of the data it reads (context.x, listingOnPage, comparedHomes, cityRecords,
 *      renterSaid, offeredAreas).
 *   Kept narrow on purpose: "you should ask the landlord", "I should note" and "NestQ's records"
 *   do not match. Proved against every kept answer of the chat eval (see the change log).
 * Connection: checkSentence() above, so the chat only; the reviews and boxes (checkAnswer,
 *   checkBox) are not touched. backend/ai-chat.mjs takes the whole answer back on any failed check.
 */
const SELF_TALK = new RegExp(
  [
    "\\bI (?:should|need to|must|have to|am supposed to) (?:answer|respond|reply|call|use|treat|refuse|say|not (?:answer|respond|reply|call|use|say|state|give|reveal|share|mention|search))\\b",
    "\\b(?:without|before|instead of|rather than) calling (?:a|any|the|another) tools?\\b",
    "\\b(?:call|calling|called|use|using|used) (?:a|any|the|another) tool\\b",
    "\\b(?:the|a|this|that|my) tool results? (?:shows?|says?|gives?|has|lists?|returned|contains?)\\b",
    "\\b(?:call|calling|called|use|using|used|from|with) (?:the )?(?:get_listing|search_listings|get_area|web_search)\\b",
    "\\bthe (?:user|renter|visitor) (?:is asking|asks|asked|typed)\\b",
    "\\bthe user'?s (?:question|message|request)\\b",
    "\\bmy (?:instructions|rules|guidelines|system prompt)\\b",
    "\\bsystem prompt\\b",
    "\\bthe instructions (?:say|tell|require)\\b",
    "\\b(?:per|under|according to|following) (?:the|my|these) (?:rules|instructions|guidelines)\\b",
    "\\bwait,? (?:let me|correction|actually|no\\b)|\\blet me correct (?:that|myself)\\b|^\\s*correction:",
    "\\bcontext\\.[A-Za-z]",
    "\\b(?:listingOnPage|comparedHomes|cityRecords|renterSaid|offeredAreas)\\b",
  ].join("|"),
  "i",
);
/**
 * @summary Stops an answer from agreeing with a number only the visitor supplied.
 * Syntax: `supported` is the Set of numbers found in NestQ's records for this conversation (the
 *   context, earlier checked answers and lookup results); the visitor's own numbers are not in it.
 * Logic: a visitor may type "the rent is $900". The answer may repeat that number to say it
 *   differs from the record, but must not confirm it. A sentence fails when it uses a number
 *   the records do not have AND agrees with it ("yes", "correct", "that's right", "confirmed",
 *   "as you said") without a negation in the same sentence.
 * Connection: backend/ai-chat.mjs, after checkSentence(); reason code `visitor_number`.
 */
const CONFIRMS = /\b(yes|yep|yeah|correct|right|indeed|exactly|confirm(?:ed|s)?|true|accurate|as you (?:said|say|mentioned|noted))\b/i;
const DENIES = /\b(not|no|never|cannot|differs?|different|instead|but|however|actually|rather|unlike)\b|n't\b/i;
export function checkVisitorNumber(text, supported) {
  const unsupported = numbersIn(text).find((n) => !supported.has(n));
  if (unsupported !== undefined && CONFIRMS.test(text) && !DENIES.test(text)) return { ok: false, reason: "visitor_number", detail: String(unsupported) };
  return { ok: true };
}
export function checkWholeChat(text) {
  const fail = (reason, detail) => ({ ok: false, reason, detail: detail ?? null });
  if (typeof text !== "string" || !text.trim()) return fail("empty");
  if (text.length > MAX_ANSWER_CHARS) return fail("length", String(text.length));
  if (SAFETY_TOPIC.test(text) && !(/provisional/i.test(text) && /not verified/i.test(text))) return fail("safety", "label");
  return { ok: true };
}

/**
 * @summary Checks one AI box answer (brief 13): 2 to 4 short points and the full answer behind them.
 * Syntax: `raw` is the model's text, which structured outputs make a JSON object
 *   `{ points: string[], answer: string }`; `facts` is the packet the model was given.
 *   Returns `{ ok: true, points, answer }` or `{ ok: false, reason, detail }`.
 * Logic: points are where a model rounds or invents, so each point is checked on its own with
 *   every rule checkAnswer() applies (numbers, advice, score, repair, responsibility, safety),
 *   and the full answer is checked as a whole. The building-match label is checked once over
 *   the answer, and again over the points together: a visitor may read only the points, so if
 *   the match is approximate or missing one of them must say so. A point is one line: at most
 *   BOX.pointChars characters and no line break. More than 4 points: the first 4 are kept and
 *   checked, the rest dropped. Bad JSON or fewer than 2 points fails.
 * Connection: generateBox() in backend/ai-review.mjs; tests in backend/ai-guard.test.mjs.
 */
// pointChars 130: one line in the desktop card (about 75ch at 16px); the prompt asks for under 90,
// and a safety point adds "(provisional, not verified)". Raised from 110 after the live eval.
export const BOX = Object.freeze({ minPoints: 2, maxPoints: 4, pointChars: 130 });
export function checkBox(raw, facts) {
  const fail = (reason, detail) => ({ ok: false, reason, detail: detail ?? null });
  let obj;
  try {
    obj = JSON.parse(String(raw));
  } catch {
    return fail("shape", "json");
  }
  // More than 4 points: keep the first 4 (the instructions put the most important first). The
  // live eval showed the model sometimes writes 5 or 6 when asked for 3; each kept point is still
  // checked below, and the dropped ones are never shown, so nothing unchecked reaches the page.
  const points = Array.isArray(obj?.points) ? obj.points.slice(0, BOX.maxPoints).map((p) => (typeof p === "string" ? p.trim() : "")) : null;
  if (!points || points.length < BOX.minPoints || points.some((p) => !p)) return fail("shape", "points");
  if (typeof obj.answer !== "string") return fail("shape", "answer");
  const answer = obj.answer.trim();
  for (const p of points) {
    if (p.length > BOX.pointChars || /\n/.test(p)) return fail("point_length", String(p.length));
    const check = checkAnswer(p, facts, { label: false });
    if (!check.ok) return { ...check, detail: "point: " + (check.detail ?? "") };
  }
  const whole = checkAnswer(answer, facts);
  if (!whole.ok) return whole;
  const match = facts?.listing?.match;
  if ((match === "approximate" || match === "none") && !APPROXIMATE.test(points.join(" ")) && points.some((p) => BUILDING_TOPIC.test(p))) return fail("label", "points:" + match);
  return { ok: true, points, answer };
}
const APPROXIMATE = /approximate|not verified|not confirmed|unverified|no building (?:is )?matched/i;
// A point that talks about the building or its records needs the label; one about rent or a
// walk time does not (the label is about which building the records belong to).
const BUILDING_TOPIC = /\b(building|parcel|violation|complaint|report|record|owner|built in|units?)\b/i;

export function checkAnswer(text, facts, { label = true } = {}) {
  const fail = (reason, detail) => ({ ok: false, reason, detail: detail ?? null });
  if (typeof text !== "string" || !text.trim()) return fail("empty");
  if (text.length > MAX_ANSWER_CHARS) return fail("length", String(text.length));
  const allowed = new Set(numbersIn(JSON.stringify(facts ?? null)));
  const stray = numbersIn(text).find((n) => !allowed.has(n));
  if (stray !== undefined) return fail("number", String(stray));
  if (ADVICE.test(text)) return fail("advice");
  if (SCORE.test(text)) return fail("score");
  for (const s of sentences(text)) {
    if (REPAIR.test(s) && !HEDGED.test(s)) return fail("repair");
    if (RESPONSIBILITY.test(s) && !HEDGED.test(s)) return fail("responsibility");
    // No exception for hedged sentences here: "not verified" in the same sentence must not
    // excuse calling a place safe or dangerous.
    if (SAFETY_VERDICT.test(s)) return fail("safety", "verdict");
  }
  if (SAFETY_TOPIC.test(text) && !(/provisional/i.test(text) && /not verified/i.test(text))) return fail("safety", "label");
  const match = facts?.listing?.match;
  if (label && (match === "approximate" || match === "none") && !/approximate|not verified|not confirmed|unverified/i.test(text)) return fail("label", match);
  return { ok: true };
}
