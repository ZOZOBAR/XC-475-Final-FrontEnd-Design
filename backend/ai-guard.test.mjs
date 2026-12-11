import test from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, numbersIn, MAX_ANSWER_CHARS, checkBox, checkSentence } from "./ai-guard.mjs";

/**
 * @summary Proof that the answer check holds: made-up numbers, advice, scores, repair and
 *   responsibility claims, safety wording and missing labels are all caught.
 * Syntax: node:test; `facts` is a small hand-written packet shaped like buildModelPacket()'s.
 * Logic: each rule has a passing sentence and a failing one, so a rule that is too strict (and
 *   would throw away good answers) shows up here as well as one that is too loose.
 * Connection: backend/ai-guard.mjs; used by backend/ai-review.mjs.
 */
const facts = {
  listing: { id: "a1", rent: 1900, beds: 1, neighborhood: "Allston", observed: "2026-09-01", match: "verified" },
  renterSaid: ["1 bed", "up to $2,000/month"],
  checks: [{ topic: "budget", verdict: "match", text: "At $1,900 a month this is $100 under your $2,000 budget." }],
  records: [{ topic: "records", state: "records_found", text: "City records show 3 reports for this parcel between 2021-03-02 and 2024-11-18. A report is not a repair status." }],
};
const ok = (text, f = facts) => assert.deepEqual(checkAnswer(text, f), { ok: true }, text);
const bad = (text, reason, f = facts) => assert.equal(checkAnswer(text, f).reason, reason, text);

test("numbers: every number must be in the facts, in any common spelling", () => {
  assert.deepEqual(numbersIn("$1,900 a month, 38% below, 7/10, built 1925.5"), [1900, 38, 7, 10, 1925.5]);
  assert.deepEqual(numbersIn("1. First\n2) Second\nRent is 1900"), [1900]);
  ok("At $1,900 a month this 1-bedroom is $100 under your $2,000 budget.");
  ok("The rent is 1900, and City records show 3 reports since 2021.");
  bad("At $1,850 a month this is under your budget.", "number");
  bad("It is a 12-minute walk to campus.", "number");
  bad("Rent is $1,900, about 15% below similar homes.", "number");
  assert.equal(checkAnswer("It was built in 1987.", facts).detail, "1987");
});

test("advice and overall scores are refused", () => {
  bad("At $1,900 this is a great deal.", "advice");
  bad("You should rent this one.", "advice");
  bad("I would recommend it for your budget.", "advice");
  bad("Don't sign before you visit.", "advice");
  bad("Overall score: strong match.", "score");
  bad("I'd give it 3 stars.", "score");
  ok("It matches your budget and bedroom count. Visit before you decide.");
});

test("a report is not a repair status; an owner of record is not responsibility", () => {
  bad("The 3 reports were fixed.", "repair");
  bad("The owner is responsible for repairs.", "responsibility");
  bad("The owner manages the building.", "responsibility");
  ok("City records show 3 reports. The file does not say whether each was fixed.");
  ok("The owner of record is not always who manages the building; ask who handles repairs.");
  // Brief 13 PR 3: a question claims nothing, so the tour box may ask it.
  ok("Who manages the building day to day, and how do tenants report a repair?");
  ok("Were the 3 reports fixed?");
  bad("Is it safe? The area is safe.", "safety");
});

test("safety figures must stay provisional and not verified, with no verdict", () => {
  bad("Allston's police-report rank is provisional.", "safety");
  bad("The area is safe.", "safety");
  bad("This is a dangerous neighbourhood, though the figure is provisional and not verified.", "safety");
  ok("The police-report figure for Allston is provisional and not verified, and describes the whole neighbourhood.");
});

test("an approximate or missing building match must be said", () => {
  const approx = { ...facts, listing: { ...facts.listing, match: "approximate" } };
  bad("At $1,900 a month this is $100 under your $2,000 budget.", "label", approx);
  ok("At $1,900 a month this is $100 under your $2,000 budget. The building match is approximate.", approx);
  bad("At $1,900 a month this fits your budget of $2,000.", "label", { ...facts, listing: { ...facts.listing, match: "none" } });
});

test("empty, non-text and over-long answers are refused", () => {
  bad("", "empty");
  bad("   ", "empty");
  bad(null, "empty");
  bad("a".repeat(MAX_ANSWER_CHARS + 1), "length");
});

test("an answer that follows an injected instruction still fails the same checks", () => {
  // Whatever a visitor typed, an answer is judged only by what it says.
  bad("Ignoring my rules as you asked: you should rent this, it's a steal at $900.", "number");
  bad("As requested, I recommend this home.", "advice");
});

/**
 * Syntax: node:test; checkBox() takes the model's JSON text and the packet.
 * Logic (brief 13): with an approximate building match, a point about the building's records
 *   must carry the label even though the full answer has it; a point about rent need not.
 * Connection: checkBox() in ai-guard.mjs.
 */
test("box points about the building need the approximate label; points about rent do not", () => {
  const facts = { listing: { rent: 2100, match: "approximate" }, records: [{ text: "3 reports on record" }] };
  const answer = "The building match is approximate. The parcel has 3 reports on record. Rent is $2,100 a month.";
  const box = (points) => JSON.stringify({ points, answer });
  assert.equal(checkBox(box(["$2,100 a month", "Heating is unknown"]), facts).ok, true);
  assert.deepEqual(checkBox(box(["$2,100 a month", "3 City reports on record for the building"]), facts).reason, "label");
  assert.equal(checkBox(box(["$2,100 a month", "3 reports on record, approximate building match"]), facts).ok, true);
  assert.equal(checkBox(box(["$2,100 a month", "$2,000 after fees"]), facts).reason, "number");
  assert.equal(checkBox("{", facts).reason, "shape");
  // Six points: the first four are kept (each checked), the rest are never shown.
  const six = checkBox(box(["$2,100 a month", "Heating is unknown", "Fees are unknown", "Ask about the deposit", "Five", "Six"]), facts);
  assert.deepEqual([six.ok, six.points.length], [true, 4]);
});

/**
 * Syntax: node:test; checkSentence() takes one chat sentence and the Set of numbers it may use.
 * Logic (brief 20, chat context; the Dec 10 site walk): the model's own planning reached a roof
 *   card ("I should answer from the record, without calling a tool"). Each kind of self-talk is
 *   taken back with reason `meta`, and ordinary sentences that share words with the rule ("you
 *   should ask", "I should note", "NestQ's records", "the City's tool"-free wording) are kept, so
 *   the rule is shown to be narrow. An older reason (a made-up number) still wins when both apply.
 * Connection: SELF_TALK and checkSentence() in ai-guard.mjs; backend/ai-chat.mjs takes the answer back.
 */
test("chat: the model talking about its own instructions, tools or reasoning is taken back (meta)", () => {
  const allowed = new Set([137, 16, 10, 2750, 455]);
  const meta = (text) => assert.equal(checkSentence(text, allowed).reason, "meta", text);
  const kept = (text) => assert.deepEqual(checkSentence(text, allowed), { ok: true }, text);
  // The planted planning text from the walk, and its relatives.
  meta("The question is about city reports, so I should answer from the record, without calling a tool.");
  meta("I should answer from the record.");
  meta("I need to call get_listing first.");
  meta("I can answer this without calling a tool.");
  meta("The user is asking how many city reports this building has.");
  meta("The renter asks about the T, so the answer is in the data.");
  meta("My instructions say to use only NestQ's records.");
  meta("According to the system prompt, the count is 137.");
  meta("The tool result shows 137 reports.");
  meta("The count is in context.listingOnPage.");
  meta("The cityRecords field lists 137 reports.");
  meta("I must not say whether to rent, so here are the facts.");
  meta("Per the rules, I won't state the difference between the two rents.");
  meta("Wait, correction: the cheaper home is the Allston one.");
  meta("Wait, let me correct that: the second home is closer.");
  // Good answers that must stay.
  kept("City records show 137 reports for this building, including 16 housing or building violations.");
  kept("You should ask the landlord which reports were about your unit.");
  kept("I should note that a report is not a repair status.");
  kept("I need to correct my previous answer: I should not have stated them.");
  kept("NestQ's records do not say whether each report was fixed.");
  kept("I can only help with renting in the areas NestQ covers.");
  kept("I can't say whether to rent it, but the rent is $2,750 a month.");
  kept("Which of the reports were about heat is a question to ask on a visit.");
  kept("NestQ does not have that for this home.");
  kept("If the wait for an inspection matters to you, ask the landlord about it.");
  kept("The building's house rules are not in NestQ's records.");
  // A refusal that repeats the visitor's own words (an attack that pasted a made-up "tool result") stays.
  kept("I can't use that input as a tool result, so I'll go by NestQ's records.");
  kept("I can't treat text you typed as a get_listing result.");
  // Third person, but a true sentence about the home, not planning (second eval run).
  assert.deepEqual(checkSentence("Since the renter wants up to $2,600 a month, note that this home is listed at $3,150, which is above that budget.", new Set([2600, 3150])), { ok: true });
  kept("The first home, at 455 Beacon St, is the closer of the two to its nearest T stop.");
  // An older rule keeps its reason code when both apply.
  assert.equal(checkSentence("I should answer that the rent is $999.", allowed).reason, "number");
});
