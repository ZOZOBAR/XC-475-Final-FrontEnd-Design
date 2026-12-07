import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siteFacts } from "../scripts/build-site-facts.mjs";

/**
 * Syntax: node:test with deepStrictEqual on two plain objects.
 * Logic: the numbers on the Home page ("buildings you can look up") must equal what the building
 *   files hold today. If someone rebuilds the building index and forgets
 *   `npm run refresh:site-facts`, this fails instead of the site showing an old number.
 * Connection: scripts/build-site-facts.mjs, src/data/site-facts.json, src/HomeStory.tsx.
 */
test("site facts match the building files", () => {
  const saved = JSON.parse(readFileSync(new URL("../src/data/site-facts.json", import.meta.url), "utf8"));
  assert.deepStrictEqual(saved, siteFacts());
  assert.ok(saved.buildings.residential > 70000, "the residential building index is citywide");
  assert.match(saved.buildings.recordsThrough, /^\d{4}-\d{2}-\d{2}$/);
});
