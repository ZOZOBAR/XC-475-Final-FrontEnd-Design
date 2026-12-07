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
 *   - `length` / `empty`: it is too long or blank.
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

// A sentence that says a thing is unknown or not implied may use the risky words.
// "n't" is matched on its own: `\b` never falls between the "s" and the "n" of "doesn't", so
// inside the group it could not match and "It doesn't say who manages the building" was taken
// back as a claim about responsibility (found by the chat eval, December 7).
const HEDGED = /\b(not|never|whether|unknown|unclear|no record|cannot|ask|may|might)\b|n't\b/i;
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
 *   safe/dangerous verdict stops the answer. checkWholeChat() runs when the answer ends: safety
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
  return { ok: true };
}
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

export function checkAnswer(text, facts) {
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
  if ((match === "approximate" || match === "none") && !/approximate|not verified|not confirmed|unverified/i.test(text)) return fail("label", match);
  return { ok: true };
}
