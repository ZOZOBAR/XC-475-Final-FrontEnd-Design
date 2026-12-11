/**
 * @summary Pre-writes the place cards of one map area with Claude and web search, checks every
 *   fact and description automatically, and builds the static files the map loads (brief 18 §4c).
 * Syntax: `node scripts/prewrite-places.mjs [area] [--limit N] [--max-usd 7] [--concurrency 3]
 *   [--selection] [--build-only | --verify [--retry-dropped]]`. Top-level await; `@anthropic-ai/sdk` `client.messages.create`, first with
 *   Anthropic's server-side `web_search` tool, then with a JSON Schema as `output_config.format`
 *   (structured outputs: the answer is schema-checked JSON, never parsed from prose).
 * Logic: 1) read the OSM place list (scripts/import-places.mjs wrote it, nearest a listed home
 *   first); 2) skip places already written (resumable: progress is saved after every place);
 *   3) per place, two requests: the model searches (at most 2 searches) and writes its findings
 *   (the API attaches the cited passages, which are the only page text we can read and so the
 *   only text a fact may rest on); a second, search-less request fills the card from those
 *   passages alone; 4) backend/places-check.mjs keeps only
 *   facts and descriptions the cited passages or the OSM tags support; 5) cost is added up from
 *   the usage each response reports (token prices and the per-search price from
 *   backend/ai-model.mjs) and the run stops before `--max-usd`; 6) `--verify` is a second look:
 *   the model, as a strict checker, lists claims in each kept description that the passages do
 *   not state; such a description is rewritten once without them, or dropped; 7) the compact
 *   public files are rebuilt (every record is re-checked from its stored answer and passages). The API key comes from the environment or is parsed from `.dev.vars` in this process
 *   and is never printed, logged or written anywhere.
 * Connection: reads backend/data/places/<area>.osm.json; writes backend/data/places/<area>.written.json
 *   (full records with the stored passages), public/places/<area>.json and public/places/manifest.json
 *   (fetched by src/map/placesData.ts), and a row in backend/data/manifest.json.
 */
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { costMicroUsd, DEFAULT_MODEL } from "../backend/ai-model.mjs";
import { checkPlace, evidenceFound, isReviewSite } from "../backend/places-check.mjs";
import { recordManifest } from "./lib/manifest.mjs";
import { AREA_BOUNDS, OSM_LICENCE } from "./import-places.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const areaId = args[0] && !args[0].startsWith("--") ? args[0] : "fenway";
const LIMIT = Number(flag("--limit", Infinity));
const MAX_USD = Number(flag("--max-usd", 7));
const CONCURRENCY = Math.max(1, Math.min(4, Number(flag("--concurrency", 3))));
const BUILD_ONLY = args.includes("--build-only");
const VERIFY = args.includes("--verify");
// The same model the Worker uses (wrangler.toml AI_MODEL), so its price table applies as it is.
const MODEL = process.env.AI_MODEL || DEFAULT_MODEL;
const MAX_SEARCHES = 2;
const WORST_CASE_MICRO = 45000; // one place at its dearest: two searches plus their pages; reserved before a call starts
const OSM_FILE = `backend/data/places/${areaId}.osm.json`;
const WRITTEN_FILE = `backend/data/places/${areaId}.written.json`;
// Syntax: the "en-CA" locale writes dates as YYYY-MM-DD. Logic: the day in Boston, not in UTC
// (an evening run in Boston is already "tomorrow" in UTC, and the card shows this date).
const bostonDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const today = () => bostonDay(Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @summary Finds the API key without ever showing it.
 * Syntax: `process.env` first; else the line `ANTHROPIC_API_KEY=...` of `.dev.vars`, read with a
 *   regular expression. Logic: the value goes straight into the SDK client and nowhere else.
 * Connection: `.dev.vars` is git-ignored and is the file `wrangler dev` reads.
 */
function apiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  if (!existsSync(".dev.vars")) return null;
  const m = /^\s*ANTHROPIC_API_KEY\s*=\s*"?([^"\r\n]+)"?\s*$/m.exec(readFileSync(".dev.vars", "utf8"));
  return m ? m[1].trim() : null;
}

/* Syntax: two fixed instruction texts. Logic: the work is split in two requests so that every
   stored fact rests on text we can read. Request 1 searches and writes findings; the API attaches
   to each sentence the passage of the page it rests on (the page text itself is encrypted).
   Request 2 never sees the web or the findings: it gets only those cited passages and the OSM
   row, and fills the schema from them. Connection: callPlace() below. */
const SEARCH_SYSTEM = [
  "You look up one place on a map of Boston for people who are new to the city. You get the place from OpenStreetMap (name, kind, coordinates, sometimes an address).",
  "Search the web for this exact place at this location. One search is usually enough; use a second only if the first did not find the place.",
  "Then write 'Findings:' followed by short plain sentences, one fact per sentence, each resting on a search result:",
  "- what kind of place it is and what it sells, serves or offers;",
  "- its street address;",
  "- its opening hours, with every day of the week and the times exactly as a result lists them for this location;",
  "- its price level, only if a result shows dollar signs for it;",
  "- whether a result says it has permanently closed or moved.",
  "State only what the results say about this business at this location. If the results are about another branch or another business, say that the place was not found. Add nothing from memory. No opinions, ratings or review quotes.",
].join("\n");
const RECORD_SYSTEM = [
  "You fill in a short place card for a map of Boston, for people new to the city. You get one place from OpenStreetMap and passages quoted from web pages about it. Use only the passages and the OpenStreetMap row. Never add anything from memory.",
  "- found: true only when the passages are clearly about this business at this location (same name, same street or the same part of Boston). Another branch or another business is found=false.",
  "- Use null (or an empty hours list) for anything the passages do not state. Never guess.",
  "- hours: either all seven days or an empty list. Each day is 24-hour 'HH:MM-HH:MM' (several ranges joined by commas), or 'closed'. Only when a passage states the hours.",
  "- kind: two to four plain words, such as 'Sushi restaurant' or 'Hardware store', using words from the passages or the OpenStreetMap row.",
  "- address: the street address as a passage gives it, else null.",
  "- price_level: only when a passage shows dollar signs for this place; otherwise 'none'.",
  "- appears_closed: 'closed' only when a passage says the business has permanently closed; 'open' when passages show it operating; otherwise 'unknown'.",
  "- description: two or three plain sentences in your own words, for a newcomer: what the place is, what it sells or serves, and which street it is on, using only what the passages and the OpenStreetMap row say. Neutral and factual. No praise or sales words (best, famous, popular, beloved, iconic, cozy, great, authentic, unique and the like), no ratings, no reviews, no quotation marks, no prices, no opening hours, no numbers at all. Do not mention OpenStreetMap, the passages, sources or listings. Do not copy a passage's sentences. If found is false, description is null.",
].join("\n");

const DAY_ENUM = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
// Review sites are kept out of the search: the cards carry no ratings and no review text, and
// facts are better taken from the business's own page or a directory.
// The search tool matches whole domains, so the common country sites are listed too; anything
// that still slips through is dropped by isReviewSite() when the turn is read.
const BLOCKED_SITES = ["yelp.com", "yelp.ca", "yelp.co.uk", "yelp.ie", "yelp.com.au", "tripadvisor.com", "tripadvisor.ca", "tripadvisor.co.uk", "tripadvisor.in", "tripadvisor.ie", "tripadvisor.com.au"];
const SEARCH_TOOLS = [{ type: "web_search_20250305", name: "web_search", max_uses: MAX_SEARCHES, blocked_domains: BLOCKED_SITES, user_location: { type: "approximate", city: "Boston", region: "Massachusetts", country: "US", timezone: "America/New_York" } }];
const RECORD_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["found", "appears_closed", "kind", "address", "hours", "price_level", "description"],
  properties: {
    found: { type: "boolean" },
    appears_closed: { type: "string", enum: ["open", "closed", "unknown"] },
    kind: { type: ["string", "null"] },
    address: { type: ["string", "null"] },
    hours: { type: "array", items: { type: "object", additionalProperties: false, required: ["day", "hours"], properties: { day: { type: "string", enum: DAY_ENUM }, hours: { type: "string" } } } },
    price_level: { type: "string", enum: ["$", "$$", "$$$", "$$$$", "none"] },
    description: { type: ["string", "null"] },
  },
};

/** Syntax: the search tool's `page_age` text in, an ISO date or null out. Logic: "3 days ago"
 *  and written dates are read; anything else is null (no date shown). */
function pageDate(age, now) {
  if (!age) return null;
  const ago = /(\d+)\s+(day|week|month|year)s?\s+ago/i.exec(age);
  if (ago) {
    const days = Number(ago[1]) * { day: 1, week: 7, month: 30, year: 365 }[ago[2].toLowerCase()];
    return new Date(now - days * 86400000).toISOString().slice(0, 10);
  }
  const parsed = Date.parse(age);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

/**
 * @summary Reads the search turn: the cited pages with their passages, and the queries used.
 * Syntax: `content` is the response's blocks: `text` blocks may carry `citations`
 *   (`web_search_result_location` with `url`, `title`, `cited_text`), `web_search_tool_result`
 *   blocks list the pages shown (`url`, `title`, `page_age`; their text is encrypted).
 * Logic: only https pages that were actually cited become sources; each keeps up to eight passages
 *   of at most 600 characters. Connection: callPlace() below; checkPlace() reads the result.
 */
export function readTurn(content, now = Date.now()) {
  const ages = new Map(content.filter((b) => b.type === "web_search_tool_result" && Array.isArray(b.content)).flatMap((b) => b.content.map((r) => [r.url, r.page_age ?? null])));
  const sources = new Map();
  for (const block of content) {
    if (block.type !== "text") continue;
    for (const c of block.citations ?? []) {
      if (c.type !== "web_search_result_location" || !c.url) continue;
      let url;
      try {
        url = new URL(c.url);
      } catch {
        continue;
      }
      if (url.protocol !== "https:" || isReviewSite(url.hostname)) continue;
      const entry = sources.get(c.url) ?? { url: c.url, title: String(c.title ?? "").slice(0, 160), site: url.hostname.replace(/^www\./, ""), pageDate: pageDate(ages.get(c.url), now), retrieved: bostonDay(now), snippets: [] };
      const snippet = String(c.cited_text ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
      if (snippet && !entry.snippets.includes(snippet) && entry.snippets.length < 8) entry.snippets.push(snippet);
      sources.set(c.url, entry);
    }
  }
  const searches = content.filter((b) => b.type === "server_tool_use" && b.name === "web_search").map((b) => b.input?.query).filter(Boolean);
  return { sources: [...sources.values()], searches };
}

/**
 * @summary One request with the SDK, retried when Anthropic is busy; returns the response or why not.
 * Syntax: `client.messages.create(params)`; errors are told apart by SDK class and HTTP status.
 * Logic: 429 and 529 wait 8, 16, 32 seconds on top of the SDK's own two retries. The API's error
 *   text (never the key or the request) is printed for a rejected request so it can be fixed.
 * Connection: both requests of callPlace().
 */
async function send(client, params, label) {
  for (let attempt = 0; ; attempt++) {
    try {
      return { response: await client.messages.create(params) };
    } catch (error) {
      const busy = error instanceof Anthropic.RateLimitError || error?.status === 429 || error?.status === 529;
      if (!busy && !(error instanceof Anthropic.AuthenticationError)) console.log(`  API error for ${label}: ${String(error?.error?.error?.message ?? error?.message ?? "").slice(0, 300)}`);
      if (!busy || attempt >= 3) return { outcome: busy ? "busy" : error instanceof Anthropic.AuthenticationError ? "auth" : `error ${error?.status ?? error?.name ?? ""}`.trim() };
      await sleep(8000 * 2 ** attempt);
    }
  }
}

/**
 * @summary One place: search and collect cited passages, then fill the card from those passages.
 * Syntax: request 1 has only the `web_search` tool; "pause_turn" means Anthropic paused its own
 *   search loop, and the same messages plus the partial turn are sent back. Request 2 uses
 *   `output_config.format` (structured outputs), so its text is JSON of RECORD_SCHEMA's shape.
 * Logic: thinking off and low effort like the Worker's calls. No cited passage means nothing was
 *   found: request 2 is skipped and the place stays OpenStreetMap-only. Every response's usage
 *   is costed (tokens and searches), also when the place fails.
 * Connection: the main loop below; cost through costMicroUsd() of backend/ai-model.mjs.
 */
async function callPlace(client, place, areaName) {
  const row = JSON.stringify({ name: place.name, kind: place.osmKind ?? place.kind, cuisine: place.cuisine, address: place.address, website: place.website, latitude: place.lat, longitude: place.lng });
  const messages = [{ role: "user", content: `Place from OpenStreetMap, in ${areaName}, Boston, Massachusetts:\n${row}` }];
  const content = [];
  let micro = 0;
  for (let turn = 0; turn < 3; turn++) {
    const { response, outcome } = await send(client, { model: MODEL, max_tokens: 1200, thinking: { type: "disabled" }, output_config: { effort: "low" }, system: [{ type: "text", text: SEARCH_SYSTEM, cache_control: { type: "ephemeral" } }], tools: SEARCH_TOOLS, messages }, place.name);
    if (!response) return { ok: false, micro, outcome };
    micro += costMicroUsd(response.usage);
    content.push(...response.content);
    if (response.stop_reason === "refusal") return { ok: false, micro, outcome: "refusal" };
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  const turn = readTurn(content);
  if (turn.sources.length === 0) return { ok: true, micro, answer: null, ...turn };
  const passages = turn.sources.map((s, i) => `[${i + 1}] ${s.site} · ${s.title}\n${s.snippets.map((t) => `- ${t}`).join("\n")}`).join("\n\n");
  const { response, outcome } = await send(client, { model: MODEL, max_tokens: 900, thinking: { type: "disabled" }, output_config: { effort: "low", format: { type: "json_schema", schema: RECORD_SCHEMA } }, system: [{ type: "text", text: RECORD_SYSTEM, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: `Place from OpenStreetMap, in ${areaName}, Boston, Massachusetts:\n${row}\n\nPassages quoted from web pages:\n${passages}` }] }, place.name);
  if (!response) return { ok: false, micro, outcome };
  micro += costMicroUsd(response.usage);
  if (response.stop_reason !== "end_turn") return { ok: false, micro, outcome: response.stop_reason ?? "error" };
  let answer;
  try {
    answer = JSON.parse(response.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
  } catch {
    return { ok: false, micro, outcome: "bad-json" };
  }
  // "none" is the schema's word for "no price level stated"; stored as null like every missing fact.
  if (answer.price_level === "none") answer.price_level = null;
  return { ok: true, micro, answer, ...turn };
}

/* Syntax: two more fixed instruction texts and their JSON Schemas. Logic: the second look.
   The word rules in places-check.mjs cannot see a small inference ("inside the market", "student
   productions"), so every description is read once more against its passages: the model splits
   it into claims and must copy, for each, the exact phrase that states it. Code then looks that
   phrase up in the stored text (evidenceFound in places-check.mjs); a claim with no phrase, or
   a phrase that is not there, is unsupported. Such a description is rewritten once without
   those claims, and dropped if the rewrite still fails. Connection: verifyPlace() below. */
const JUDGE_SYSTEM = [
  "You check a short description of a place against passages quoted from web pages and the place's OpenStreetMap row.",
  "Split the description into its separate factual claims (what the place is, what it sells or serves, where it is, what it is inside or next to, who runs it, its history, its audience, how it works). For each claim, copy into `evidence` the shortest exact phrase from the passages, the page titles or the row that states it, word for word. If nothing states it, `evidence` is an empty string.",
  "A reasonable guess that the text does not state has no evidence. Do not invent or paraphrase evidence: it must be copied exactly.",
].join("\n");
const JUDGE_SCHEMA = { type: "object", additionalProperties: false, required: ["claims"], properties: { claims: { type: "array", items: { type: "object", additionalProperties: false, required: ["claim", "evidence"], properties: { claim: { type: "string" }, evidence: { type: "string" } } } } } };
const REWRITE_SYSTEM = [
  "You rewrite a short description of a place for a map of Boston so that it states only what the passages and the OpenStreetMap row state. You get the description and the claims in it that are not supported: leave those claims out completely.",
  "One to three plain sentences in your own words (one is fine when the passages support no more; never pad): what the place is, what it sells or serves, which street it is on. Neutral and factual. No praise or sales words, no ratings, no reviews, no quotation marks, no prices, no opening hours, no numbers. Do not mention OpenStreetMap, passages, sources or listings. Do not copy a passage's sentences. Add nothing new.",
].join("\n");
const REWRITE_SCHEMA = { type: "object", additionalProperties: false, required: ["description"], properties: { description: { type: "string" } } };

/**
 * @summary The second look at one kept description; returns the review to store and its cost.
 * Syntax: up to three small requests without web search, each with `output_config.format`.
 * Logic: judge → supported: `{ verdict: "supported" }`. Otherwise rewrite once, run the word
 *   rules (checkPlace) and the judge again: `{ verdict: "rewritten", description }` when both
 *   pass, else `{ verdict: "dropped", drop: "unsupported claim" }`.
 * Connection: the `--verify` run below; checkPlace() applies the stored review.
 */
async function verifyPlace(client, place, w, areaName) {
  const row = JSON.stringify({ name: place.name, kind: place.osmKind ?? place.kind, cuisine: place.cuisine, address: w.record.facts.address?.text ?? place.address, area: `${areaName}, Boston` });
  const passages = w.sources.map((s, i) => `[${i + 1}] ${s.site} · ${s.title}\n${s.snippets.map((t) => `- ${t}`).join("\n")}`).join("\n\n");
  let micro = 0;
  const ask = async (system, schema, text) => {
    const { response, outcome } = await send(client, { model: MODEL, max_tokens: 500, thinking: { type: "disabled" }, output_config: { effort: "low", format: { type: "json_schema", schema } }, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: text }] }, place.name);
    if (!response) return { outcome };
    micro += costMicroUsd(response.usage);
    if (response.stop_reason !== "end_turn") return { outcome: response.stop_reason ?? "error" };
    try {
      return { value: JSON.parse(response.content.filter((b) => b.type === "text").map((b) => b.text).join("")) };
    } catch {
      return { outcome: "bad-json" };
    }
  };
  const context = `OpenStreetMap row:\n${row}\n\nPassages quoted from web pages:\n${passages}`;
  const pool = `${row}\n${passages}`;
  /* Syntax: one judge request; returns the unsupported claims, or null when the request failed.
     Logic: the model's word is not taken for it: each copied phrase must be in the stored text. */
  const judge = async (description) => {
    const answer = await ask(JUDGE_SYSTEM, JUDGE_SCHEMA, `${context}\n\nDescription to check:\n${description}`);
    if (!answer.value) return { outcome: answer.outcome };
    return { unsupported: answer.value.claims.filter((c) => !evidenceFound(c.evidence, pool)).map((c) => String(c.claim).slice(0, 160)) };
  };
  // A first wording that only failed the "talks about listings or sources" rule goes straight to the rewrite.
  const firstText = w.record.description ?? w.answer.description;
  let claims = ["any mention of listings, sources, passages, phone numbers or what is 'listed'"];
  if (w.record.description) {
    const first = await judge(firstText);
    if (!first.unsupported) return { ok: false, micro, outcome: first.outcome };
    if (first.unsupported.length === 0) return { ok: true, micro, review: { verdict: "supported" } };
    claims = first.unsupported.slice(0, 6);
  }
  const rewrite = await ask(REWRITE_SYSTEM, REWRITE_SCHEMA, `${context}\n\nDescription:\n${firstText}\n\nUnsupported claims to leave out:\n${claims.map((c) => `- ${c}`).join("\n")}`);
  if (!rewrite.value) return { ok: false, micro, outcome: rewrite.outcome };
  const dropIt = { verdict: "dropped", claims, drop: "a claim the passages do not state" };
  const rechecked = checkPlace(place, w.answer, w.sources, { description: rewrite.value.description });
  if (!rechecked.description) return { ok: true, micro, review: { ...dropIt, rewriteProblems: rechecked.descriptionProblems, rewriteTried: rewrite.value.description } };
  const second = await judge(rewrite.value.description);
  if (!second.unsupported) return { ok: false, micro, outcome: second.outcome };
  return { ok: true, micro, review: second.unsupported.length === 0 ? { verdict: "rewritten", claims, description: rewrite.value.description } : { ...dropIt, claims: [...claims, ...second.unsupported.slice(0, 3)] } };
}

/**
 * @summary Builds the compact public files from the stored records.
 * Syntax: plain object mapping; write-then-rename; sha256 of the written bytes.
 * Logic: a card needs the place, its kept facts with their sources, the description, the pages
 *   used (no passages: those stay in the repo file for the check) and the status. A place not
 *   yet written is included with status "osm-only" and OSM facts only, so every marker opens a
 *   card. The manifest row per area carries counts, sources, licence, times, model and dollars.
 * Connection: src/map/placesData.ts fetches public/places/<area>.json; the card shows the manifest's dates.
 */
function buildPublic(osm, written) {
  const counts = { full: 0, partial: 0, "osm-only": 0, unconfirmed: 0, closed: 0, notWritten: 0 };
  const places = osm.places.map((p) => {
    const w = written.places[p.id];
    // Re-checked from the stored answer and passages on every build, so a rule change or a
    // review takes effect without a new model call.
    if (w) w.record = checkPlace(p, w.answer, w.sources, w.review ?? null);
    const record = w?.record ?? checkPlace(p, null, []);
    if (!w) counts.notWritten++;
    counts[w ? record.status : "osm-only"]++;
    const shown = record.description ? (w?.sources ?? []) : (w?.sources ?? []).filter((s) => record.usedSources.includes(s.url));
    return {
      id: p.id, osm: p.osm, name: p.name, kind: p.kind, lng: p.lng, lat: p.lat,
      status: w ? record.status : "osm-only",
      written: w ? w.writtenAt : null,
      facts: record.facts,
      description: record.description,
      sources: shown.slice(0, 4).map((s) => ({ url: s.url, title: s.title, site: s.site, pageDate: s.pageDate, retrieved: s.retrieved })),
      website: p.website, phone: p.phone, cuisine: p.cuisine, osmKind: p.osmKind,
    };
  });
  mkdirSync("public/places", { recursive: true });
  const file = `public/places/${areaId}.json`;
  const body = JSON.stringify({ area: areaId, osmRetrievedAt: osm.retrievedAt, osmLicence: OSM_LICENCE, model: written.model, writtenAt: written.updatedAt ? bostonDay(Date.parse(written.updatedAt)) : null, places }) + "\n";
  writeFileSync(file + ".tmp", body);
  renameSync(file + ".tmp", file);
  const manifestFile = "public/places/manifest.json";
  const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : { areas: {} };
  manifest.areas[areaId] = {
    file: `places/${areaId}.json`,
    places: places.length,
    counts,
    sources: [
      { name: "OpenStreetMap via the Overpass API", url: osm.sourceUrl, licence: OSM_LICENCE, retrievedAt: osm.retrievedAt },
      { name: "Web pages found by Anthropic's web search tool, cited per place", url: null, licence: "Each page belongs to its publisher; only facts and our own wording are stored, with a link", retrievedAt: written.updatedAt ?? null },
    ],
    model: written.model,
    writtenAt: written.updatedAt ?? null,
    usdSpent: +(written.spentMicroUsd / 1e6).toFixed(4),
    descriptionsDropped: Object.values(written.places).filter((w) => w.record.dropped.includes("description")).length,
    secondLook: { supported: Object.values(written.places).filter((w) => w.review?.verdict === "supported").length, rewritten: Object.values(written.places).filter((w) => w.review?.verdict === "rewritten").length, dropped: Object.values(written.places).filter((w) => w.review?.verdict === "dropped").length },
    sha256: createHash("sha256").update(body).digest("hex"),
  };
  writeFileSync(manifestFile + ".tmp", JSON.stringify(manifest, null, 1) + "\n");
  renameSync(manifestFile + ".tmp", manifestFile);
  return { file, counts, total: places.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const osm = JSON.parse(readFileSync(OSM_FILE, "utf8"));
  const written = existsSync(WRITTEN_FILE) ? JSON.parse(readFileSync(WRITTEN_FILE, "utf8")) : { area: areaId, model: MODEL, spentMicroUsd: 0, updatedAt: null, failures: {}, places: {} };
  /* Section: stored records made before a rule existed. Logic: review-site pages are taken out
     of the stored sources (first run, Dec 10: country sites slipped past the block), and a
     description whose stored review no longer passes the word rules is queued for the second
     look again. Both are no-ops on a clean file. */
  for (const [id, w] of Object.entries(written.places)) {
    const kept = w.sources.filter((s) => !isReviewSite(s.site));
    const place = osm.places.find((p) => p.id === id);
    if (kept.length !== w.sources.length) {
      w.sources = kept;
      delete w.review;
    } else if (place && w.review?.verdict === "rewritten" && !checkPlace(place, w.answer, w.sources, w.review).description) delete w.review;
  }
  const save = () => {
    written.updatedAt = new Date().toISOString();
    writeFileSync(WRITTEN_FILE + ".tmp", JSON.stringify(written, null, 1) + "\n");
    renameSync(WRITTEN_FILE + ".tmp", WRITTEN_FILE);
  };

  /* Section: the second look (`--verify`). Syntax: the same worker pattern as the main run.
     Logic: every place with a kept description and no stored review is judged; resumable; the
     same dollar cap applies to the file's running total. */
  if (VERIFY) {
    const key = apiKey();
    if (!key) throw new Error("No ANTHROPIC_API_KEY in the environment or .dev.vars");
    const client = new Anthropic({ apiKey: key, maxRetries: 2, timeout: 60000 });
    const byId = new Map(osm.places.map((p) => [p.id, p]));
    // `--retry-dropped` gives each dropped description one more rewrite (a rewrite differs each
    // time; it still has to pass the word rules and the evidence look-up). Tried once per place.
    if (args.includes("--retry-dropped")) {
      for (const w of Object.values(written.places)) {
        if (w.review?.verdict !== "dropped" || w.review.retried) continue;
        w.retried = true;
        delete w.review;
      }
    }
    // Kept descriptions, plus first wordings whose only fault was talking about listings or sources.
    const todo = Object.entries(written.places)
      .filter(([id, w]) => {
        if (!byId.has(id) || w.review || !w.answer?.description) return false;
        const r = checkPlace(byId.get(id), w.answer, w.sources);
        return r.description || (r.descriptionProblems.length === 1 && r.descriptionProblems[0] === "meta");
      })
      .slice(0, LIMIT);
    console.log(`${areaId}: second look at ${todo.length} descriptions, $${(written.spentMicroUsd / 1e6).toFixed(3)} spent so far, cap $${MAX_USD}`);
    let next = 0, n = 0;
    const tally = { supported: 0, rewritten: 0, dropped: 0, failed: 0 };
    const worker = async () => {
      while (next < todo.length && written.spentMicroUsd + 20000 < MAX_USD * 1e6) {
        const [id, w] = todo[next++];
        w.record = checkPlace(byId.get(id), w.answer, w.sources);
        const result = await verifyPlace(client, byId.get(id), w, AREA_BOUNDS[areaId]?.name ?? areaId);
        written.spentMicroUsd += result.micro;
        if (result.ok) {
          w.review = { ...result.review, model: MODEL, at: today(), ...(w.retried ? { retried: true } : {}) };
          tally[result.review.verdict]++;
        } else tally.failed++;
        save();
        if (++n % 20 === 0 || result.review?.verdict !== "supported") console.log(`${n}/${todo.length} ${result.ok ? result.review.verdict.padEnd(9) : "FAILED " + result.outcome} $${(written.spentMicroUsd / 1e6).toFixed(3)}  ${w.name}${result.review?.claims ? "  ✗ " + result.review.claims.join(" | ").slice(0, 160) : ""}`);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    save();
    console.log("Second look:", tally);
  }

  if (!BUILD_ONLY && !VERIFY) {
    const key = apiKey();
    if (!key) throw new Error("No ANTHROPIC_API_KEY in the environment or .dev.vars");
    const client = new Anthropic({ apiKey: key, maxRetries: 2, timeout: 120000 });
    /* Syntax: `--selection` reads the ordered ids scripts/select-places.mjs chose for this area.
       Logic: with it, only those places are written, in that order (most useful first, spread
       over the area); every other place stays an OpenStreetMap-only card. Without the flag the
       whole list is written in file order, as Fenway was. */
    const order = args.includes("--selection") ? JSON.parse(readFileSync(`backend/data/places/${areaId}.selection.json`, "utf8")).ids : null;
    const queue = order ? order.map((id) => osm.places.find((p) => p.id === id)).filter(Boolean) : osm.places;
    const todo = queue.filter((p) => !written.places[p.id]).slice(0, LIMIT);
    const capMicro = MAX_USD * 1e6;
    let reserved = 0, done = 0, failed = 0, stopped = false;
    console.log(`${areaId}: ${Object.keys(written.places).length} written, ${todo.length} to do, $${(written.spentMicroUsd / 1e6).toFixed(3)} spent so far, cap $${MAX_USD}, model ${MODEL}`);
    /* Syntax: N async workers share one queue index. Logic: a worker reserves the worst-case cost
       before it starts a place, so the cap holds even with calls in flight. */
    let next = 0;
    const worker = async () => {
      while (next < todo.length && !stopped) {
        if (written.spentMicroUsd + reserved + WORST_CASE_MICRO > capMicro) {
          stopped = true;
          break;
        }
        const place = todo[next++];
        reserved += WORST_CASE_MICRO;
        const result = await callPlace(client, place, AREA_BOUNDS[areaId]?.name ?? areaId);
        reserved -= WORST_CASE_MICRO;
        written.spentMicroUsd += result.micro;
        if (result.ok) {
          const record = checkPlace(place, result.answer, result.sources);
          written.places[place.id] = { name: place.name, writtenAt: today(), model: MODEL, searches: result.searches, answer: result.answer, sources: result.sources, record };
          delete written.failures[place.id];
          done++;
        } else {
          written.failures[place.id] = result.outcome;
          failed++;
          if (result.outcome === "auth") stopped = true;
        }
        save();
        console.log(`${done + failed}/${todo.length} ${result.ok ? written.places[place.id].record.status.padEnd(11) : ("FAILED " + result.outcome).padEnd(11)} $${(written.spentMicroUsd / 1e6).toFixed(3)}  ${place.name}`);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    save();
    console.log(`${stopped ? "Stopped at the dollar cap (or an auth failure)" : "Finished the list"}: ${done} written, ${failed} failed this run.`);
  }

  const built = buildPublic(osm, written);
  // The re-checked records are stored too (without touching `updatedAt`, the last model call's time).
  writeFileSync(WRITTEN_FILE + ".tmp", JSON.stringify(written, null, 1) + "\n");
  renameSync(WRITTEN_FILE + ".tmp", WRITTEN_FILE);
  await recordManifest(`places-cards-${areaId}`, { label: `Place cards for ${AREA_BOUNDS[areaId]?.name ?? areaId}: OpenStreetMap places with facts and descriptions written by AI from cited web pages`, sourceUrl: osm.sourceUrl, license: `${OSM_LICENCE}. Descriptions are NestQ's own wording, written by ${written.model} from the cited pages.`, retrievedAt: written.updatedAt ?? osm.retrievedAt, observedAt: `OpenStreetMap ${osm.retrievedAt}; web pages on each place's written date`, file: built.file, rows: built.total });
  console.log(`Built ${built.file}: ${built.total} places`, built.counts, `total spent $${(written.spentMicroUsd / 1e6).toFixed(3)}`);
}
