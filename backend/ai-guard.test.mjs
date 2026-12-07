import test from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, numbersIn, MAX_ANSWER_CHARS } from "./ai-guard.mjs";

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
