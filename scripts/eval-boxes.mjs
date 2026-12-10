#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSources } from "./load-d1.mjs";
import { buildLoad, toSql } from "./lib/d1-facts.mjs";
import { boxInputs } from "../backend/ai-boxes.mjs";
import { BOX_SCHEMA } from "../backend/ai-review.mjs";
import { checkBox } from "../backend/ai-guard.mjs";
import { callModel, costMicroUsd } from "../backend/ai-model.mjs";
import { emptyPersona } from "../backend/persona.mjs";
import { openLocalD1, migrate } from "../backend/d1-local.mjs";

/**
 * @summary Live eval of the tour, Compare and Neighborhoods boxes (brief 13 PR 3).
 * Syntax: `node --env-file=<path to .dev.vars> scripts/eval-boxes.mjs [--n 30] [--max-usd 1]`.
 *   The key is read from the environment only; it is never printed or written.
 * Logic: loads today's facts into an in-memory D1, builds each box's packet exactly as the
 *   Worker does (boxInputs), calls the model with the same instructions, schema and token limit,
 *   and runs the same checks (checkBox plus the kind's own rule). Reports, per kind: how many
 *   answers would be kept, why the others were refused, point lengths, and the cost. Samples and
 *   refusals (with the refused text, for reading) go to a file in the system temp folder, never
 *   into the repo. Stops when the spend reaches --max-usd.
 *   Sample: `--n` tour listings (every listing with open violations included), n/2 comparisons
 *   of 2 to 4 homes (some across areas) and the five areas, each half with no persona and half
 *   with a budget and bedrooms.
 * Connection: backend/ai-boxes.mjs; numbers go in the PR and docs/backend.md.
 */
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const n = Math.max(3, Math.min(200, Number(option("--n", 30)) || 30));
const maxUsd = Math.max(0.01, Number(option("--max-usd", 1)) || 1);
// `--kinds area,compare` runs only those kinds (default: all three).
const kinds = option("--kinds", "tour,compare,area").split(",");
if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY first, for example with node --env-file=.dev.vars.");
  process.exit(2);
}
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
const setting = (name, fallback) => (wrangler.match(new RegExp("^" + name + '\\s*=\\s*"([^"]+)"', "m")) ?? [])[1] ?? fallback;
const load = buildLoad(await readSources());
const db = await migrate(openLocalD1());
await db.exec(toSql(load, new Date().toISOString()));
const env = { DB: db, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, AI_MODEL: setting("AI_MODEL", "claude-haiku-5-5"), AI_MAX_OUTPUT_TOKENS: setting("AI_MAX_OUTPUT_TOKENS", "900"), AI_ENABLED: "true" };
const visitorId = "e7a1c0de-0000-4000-8000-000000000e7a";

/* Syntax: a seeded shuffle (a small LCG), so a rerun picks the same sample. */
let seed = 13;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list, k) => [...list].sort(() => rand() - 0.5).slice(0, k);
const inScope = load.listings.filter((l) => l.in_scope);
const withOpen = inScope.filter((l) => JSON.parse(l.facts_json).buildingCodeViolations?.open > 0);
const persona = (i, l) => (i % 2 ? { ...emptyPersona(), budget: l ? l.rent + 200 : 3000, beds: l ? l.beds : 1 } : emptyPersona());
const jobs = [
  ...[...withOpen, ...pick(inScope.filter((l) => !withOpen.includes(l)), n - withOpen.length)].map((l) => ({ kind: "tour", listingId: l.id })),
  ...Array.from({ length: Math.ceil(n / 2) }, (_, i) => {
    const homes = pick(inScope, 2 + (i % 3));
    return { kind: "compare", listingIds: homes.map((h) => h.id), persona: persona(i, homes[0]) };
  }),
  ...load.areas.filter((a) => a.in_scope).flatMap((a, i) => [0, 1].map((j) => ({ kind: "area", area: a.name, persona: persona(i + j) }))),
];

const stats = {};
const samples = [];
let spent = 0;
for (const job of jobs.filter((j) => kinds.includes(j.kind))) {
  if (spent / 1e6 >= maxUsd) break;
  const input = await boxInputs({ visitorId, ...job }, env);
  if (input.error) throw new Error(JSON.stringify(input.error));
  const result = await callModel(env, { system: input.system, user: JSON.stringify(input.packet), schema: input.schema ?? BOX_SCHEMA });
  const cost = result.usage ? costMicroUsd(result.usage, env) : 0;
  spent += cost;
  const s = (stats[job.kind] ??= { calls: 0, kept: 0, refused: {}, pointChars: [], cost: 0 });
  s.calls++;
  s.cost += cost;
  let reason = result.ok ? null : "model:" + result.outcome;
  let check = null;
  if (result.ok) {
    check = checkBox(result.text, input.packet);
    reason = check.ok ? input.extraCheck?.(check.points) ?? null : check.reason + (check.detail ? " (" + check.detail + ")" : "");
  }
  if (reason) s.refused[reason.split(" (")[0]] = (s.refused[reason.split(" (")[0]] ?? 0) + 1;
  else {
    s.kept++;
    s.pointChars.push(...check.points.map((p) => p.length));
  }
  samples.push({ job, kept: !reason, reason, text: result.text ?? null, outputTokens: result.usage?.output_tokens ?? null, inputTokens: result.usage?.input_tokens ?? null });
  process.stdout.write(reason ? "x" : ".");
}
console.log("\n");
for (const [kind, s] of Object.entries(stats)) {
  const chars = s.pointChars.sort((a, b) => a - b);
  console.log(`${kind}: kept ${s.kept}/${s.calls} (${Math.round((100 * s.kept) / s.calls)}%), refused ${JSON.stringify(s.refused)}, point chars median ${chars[Math.floor(chars.length / 2)] ?? "-"} max ${chars.at(-1) ?? "-"}, cost $${(s.cost / 1e6).toFixed(4)} ($${(s.cost / 1e6 / s.calls).toFixed(5)} a call)`);
}
console.log(`total $${(spent / 1e6).toFixed(4)}, model ${env.AI_MODEL}, max tokens ${env.AI_MAX_OUTPUT_TOKENS}`);
const file = join(tmpdir(), `nestq-eval-boxes-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ stats, samples }, null, 2));
console.log("samples: " + file);
