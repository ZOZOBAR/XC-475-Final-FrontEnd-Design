#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { clearPlan } from "./lib/clear-test-rows.mjs";

/**
 * @summary Clears test rows from the visitor, persona, event, chat, review and activity tables in D1
 *   (activity includes the addresses typed into the address search).
 * Syntax: `parseArgs` (node:util) reads the flags; `execFileSync("node_modules/.bin/wrangler", [...])`
 *   runs this repo's wrangler without a shell (run the script from the repo root), so no value is ever re-read as a command; `--json` makes
 *   wrangler print rows as JSON.
 * Logic: DRY RUN IS THE DEFAULT. Without `--apply` the script only counts: it prints how many
 *   rows each table would lose and the exact DELETE statements, and changes nothing. With
 *   `--apply` it counts, deletes (all seven tables in one file, children before visitors), and
 *   counts again to show zero. `--local` or `--remote` must be given, so the live database is
 *   never the silent default. `usage`, `ai_checks` and `activity_counts` are not touched.
 *     node scripts/clear-test-rows.mjs --remote --from 2026-12-06 --to 2026-12-07
 *     node scripts/clear-test-rows.mjs --remote --visitor <id> [--visitor <id>]
 *     node scripts/clear-test-rows.mjs --remote --from 2026-12-07T05:00:00Z --to 2026-12-07T23:00:00Z --apply
 *   Dates are UTC (the tables store UTC). A bare date covers that whole UTC day, and `--to` is
 *   included. Boston is UTC-5 in December: a Boston day runs from 05:00Z to 05:00Z the next day.
 * Connection: SQL comes from scripts/lib/clear-test-rows.mjs (tested in
 *   backend/clear-test-rows.test.mjs); the database is `nestq` in wrangler.toml; described in
 *   docs/backend.md "Clearing test rows". Needs Node 24 and a wrangler login for `--remote`.
 */
const { values } = parseArgs({
  options: {
    from: { type: "string" },
    to: { type: "string" },
    visitor: { type: "string", multiple: true },
    apply: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    local: { type: "boolean", default: false },
    remote: { type: "boolean", default: false },
  },
});
function stop(message) {
  console.error(message);
  process.exit(1);
}
if (values.local === values.remote) stop("Say which database: --local or --remote (exactly one).");
if (values.apply && values["dry-run"]) stop("--apply and --dry-run cannot be used together.");
let plan;
try {
  plan = clearPlan({ from: values.from, to: values.to, visitors: values.visitor ?? [] });
} catch (error) {
  stop(error.message);
}
const where = values.remote ? "--remote" : "--local";

/* Syntax: runs one wrangler command and returns the rows of the first result. try/catch turns
     a failed command into one plain line instead of a stack trace.
   Logic: stdout is JSON only; wrangler's own notes go to stderr, which is passed through. On
     failure wrangler prints `{ error: { text } }`, which is shown as it is (for example "no
     such table" when the migrations have not been applied to that database).
   Connection: `wrangler d1 execute nestq`. */
function d1(args) {
  try {
    const out = execFileSync("node_modules/.bin/wrangler", ["d1", "execute", "nestq", where, "--json", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
    return JSON.parse(out)[0]?.results ?? [];
  } catch (error) {
    let text = error.message;
    try {
      text = JSON.parse(error.stdout).error.text;
    } catch {
      /* keep the plain message */
    }
    stop("wrangler could not run the statement: " + text + "\nNothing further was done.");
  }
}
function counts() {
  return plan.tables.map((t) => ({ table: t.table, rows: Number(d1(["--command", t.count])[0]?.n ?? 0) }));
}
function show(title, rows) {
  console.log("\n" + title);
  for (const r of rows) console.log("  " + r.table.padEnd(18) + String(r.rows).padStart(7));
  console.log("  " + "total".padEnd(18) + String(rows.reduce((sum, r) => sum + r.rows, 0)).padStart(7));
}

console.log("Database: nestq (" + (values.remote ? "REMOTE, the live site's data" : "local copy") + ")");
if (plan.from) console.log("Range:    " + plan.from + " up to, not including, " + plan.to + " (UTC)");
if (plan.visitors.length) console.log("Visitors: " + plan.visitors.join(", "));
const before = counts();
show(values.apply ? "Rows to delete:" : "DRY RUN. Rows that would be deleted:", before);

if (!values.apply) {
  console.log("\nStatements that --apply would run:");
  for (const t of plan.tables) console.log("  " + t.remove + ";");
  console.log("\nNothing was changed. Add --apply to delete these rows.");
} else {
  /* Syntax: the statements go in one .sql file passed with --file. Logic: one wrangler call for
     all seven deletes, children first. Connection: .cf-build/ is git-ignored build output. */
  mkdirSync(".cf-build", { recursive: true });
  const file = ".cf-build/clear-test-rows.sql";
  writeFileSync(file, plan.tables.map((t) => t.remove + ";").join("\n") + "\n");
  d1(["--file", file]);
  show("Deleted. Rows still matching (should all be 0):", counts());
}
