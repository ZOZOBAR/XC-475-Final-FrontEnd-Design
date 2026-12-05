import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { emptyPersona, applySignal, parseFreeText, reviewListing, explainListing, buildModelPacket, describePersona, DISCLAIMER } from "./persona.mjs";

/**
 * @summary Persona + rule-written review tests over the real evidence files.
 * Syntax: node:test; evidence is read from public/evidence/<area>.json exactly as the browser
 *   fetches it.
 * Logic: signals build the persona without guessing; the review mentions only what the renter
 *   stated, turns a far-from-BU home into a commute mismatch, never prints "undefined"/"null"/NaN
 *   for any of the 2,492 listings, keeps "not verified" wording for pins MAPC could not place,
 *   and always carries the information-not-advice line.
 * Connection: backend/persona.mjs; data from scripts/refresh-listing-evidence.mjs.
 */
const dir = "public/evidence";
const all = readdirSync(dir)
  .filter((f) => !["index.json", "neighborhoods.json"].includes(f))
  .flatMap((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")).listings);

test("signals build a persona and free text is parsed without guessing", () => {
  let p = emptyPersona();
  assert.deepEqual(describePersona(p), []);
  p = applySignal(p, { type: "freeText", text: "I need a quiet 2 bed near BU under $2,800, 20 min walk" });
  assert.equal(p.budget, 2800);
  assert.equal(p.beds, 2);
  assert.equal(p.destination, "bu-charles-river");
  assert.equal(p.maxCommuteMin, 20);
  assert.equal(p.priorities.quiet, 2);
  p = applySignal(p, { type: "filter", key: "area", value: "Allston" });
  assert.deepEqual(p.areas, ["Allston"]);
  p = applySignal(p, { type: "survey", answers: { priorities: { safety: 1, nonsense: 2 } } });
  assert.equal(p.priorities.safety, 1);
  assert.ok(!("nonsense" in p.priorities));
  assert.equal(p.signals.length, 3);
  assert.deepEqual(parseFreeText("something nice"), { priorities: {} });
  assert.equal(applySignal(p, { type: "reset" }).budget, null);
});

test("a home far from the renter's campus is called out, a near one is a match", () => {
  const p = applySignal(emptyPersona(), { type: "survey", answers: { destination: "bu-charles-river", priorities: { quiet: 1 } } });
  const far = all.find((o) => o.commute.destinations["bu-charles-river"]?.walk?.min > 60);
  const near = all.find((o) => o.commute.destinations["bu-charles-river"]?.walk?.min <= 10);
  const rf = reviewListing(p, far);
  const rn = reviewListing(p, near);
  assert.equal(rf.fits.find((f) => f.topic === "commute").verdict, "mismatch");
  assert.equal(rn.fits.find((f) => f.topic === "commute").verdict, "match");
  assert.match(rf.fits.find((f) => f.topic === "commute").text, /You said you want to be close to BU Charles River Campus/);
  assert.ok(rf.fits.some((f) => f.topic === "quiet"));
  assert.match(rf.headline, /misses/);
});

test("only stated preferences are reviewed; an empty persona gets the basics and a prompt to share", () => {
  const r = reviewListing(emptyPersona(), all[0]);
  assert.equal(r.fits.length, 0);
  assert.ok(r.basics.length > 0);
  assert.match(r.headline, /Tell us what matters/);
  assert.equal(r.disclaimer, DISCLAIMER);
  assert.equal(r.generatedBy, "rules");
});

test("every listing reviews cleanly: no undefined/null/NaN text, states respected, no overall score", () => {
  const p = applySignal(emptyPersona(), { type: "survey", answers: { budget: 2600, beds: 1, destination: "northeastern", commuteMode: "bike", priorities: { quiet: 2, safety: 1, maintenance: 1, price: 1, transit: 1, parks: 1, dailyLife: 1 } } });
  for (const ev of all) {
    const r = reviewListing(p, ev);
    const text = JSON.stringify([r.headline, r.fits, r.basics, r.unknowns, r.questions]);
    assert.ok(!/undefined|NaN|\bnull\b/.test(text), ev.listingId + " " + text.match(/.{40}(undefined|NaN|\bnull\b).{40}/)?.[0]);
    assert.ok(!/overall score|out of 100/i.test(text));
    if (ev.parcel.match === "none") {
      assert.ok(r.basics.some((b) => b.state === "not_verified" && /no building record is attached/.test(b.text)));
      assert.ok(!r.fits.some((f) => f.topic === "maintenance" && f.verdict !== "unknown"));
    }
    const safety = r.fits.find((f) => f.topic === "safety");
    if (safety) assert.match(safety.text, /not this street or building/);
    for (const b of explainListing(ev)) assert.ok(b.text.length > 20);
  }
});

test("the model packet is small, carries only review facts and tells the model not to add any", () => {
  const p = applySignal(emptyPersona(), { type: "freeText", text: "quiet studio near Northeastern under $2500" });
  const { system, user, packet, fallback } = buildModelPacket(p, all[0]);
  assert.ok(user.length < 6000);
  assert.match(system, /Use ONLY the facts/);
  assert.match(system, /never combine them into one score/);
  assert.equal(packet.listing.id, all[0].listingId);
  assert.equal(fallback.generatedBy, "rules");
});
