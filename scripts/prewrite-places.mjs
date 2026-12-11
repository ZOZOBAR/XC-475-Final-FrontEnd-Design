/**
 * @summary Pre-writes the place cards of one map area with Claude and web search, checks every
 *   fact and description automatically, and builds the static files the map loads (brief 18 §4c).
 * Syntax: `node scripts/prewrite-places.mjs [area] [--limit N] [--max-usd 7] [--concurrency 3]
 *   [--build-only]`. Top-level await; `@anthropic-ai/sdk` `client.messages.create`, first with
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
 *   backend/ai-model.mjs) and the run stops before `--max-usd`; 6) the compact public files are
 *   rebuilt. The API key comes from the environment or is parsed from `.dev.vars` in this process
 *   and is never printed, logged or written anywhere.
 * Connection: reads backend/data/places/<area>.osm.json; writes backend/data/places/<area>.written.json
 *   (full records with the stored passages), public/places/<area>.json and public/places/manifest.json
 *   (fetched by src/map/placesData.ts), and a row in backend/data/manifest.json.
 */
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { costMicroUsd, DEFAULT_MODEL } from "../backend/ai-model.mjs";
import { checkPlace } from "../backend/places-check.mjs";
import { recordManifest } from "./lib/manifest.mjs";
import { AREA_BOUNDS, OSM_LICENCE } from "./import-places.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const areaId = args[0] && !args[0].startsWith("--") ? args[0] : "fenway";
const LIMIT = Number(flag("--limit", Infinity));
const MAX_USD = Number(flag("--max-usd", 7));
const CONCURRENCY = Math.max(1, Math.min(4, Number(flag("--concurrency", 3))));
const BUILD_ONLY = args.includes("--build-only");
// The same model the Worker uses (wrangler.toml AI_MODEL), so its price table applies as it is.
const MODEL = process.env.AI_MODEL || DEFAULT_MODEL;
const MAX_SEARCHES = 2;
const WORST_CASE_MICRO = 45000; // one place at its dearest: two searches plus their pages; reserved before a call starts
const OSM_FILE = `backend/data/places/${areaId}.osm.json`;
const WRITTEN_FILE = `backend/data/places/${areaId}.written.json`;
const today = () => new Date().toISOString().slice(0, 10);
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
const BLOCKED_SITES = ["yelp.com", "tripadvisor.com"];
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
      if (url.protocol !== "https:") continue;
      const entry = sources.get(c.url) ?? { url: c.url, title: String(c.title ?? "").slice(0, 160), site: url.hostname.replace(/^www\./, ""), pageDate: pageDate(ages.get(c.url), now), retrieved: new Date(now).toISOString().slice(0, 10), snippets: [] };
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
  const body = JSON.stringify({ area: areaId, osmRetrievedAt: osm.retrievedAt, osmLicence: OSM_LICENCE, model: written.model, writtenAt: written.updatedAt?.slice(0, 10) ?? null, places }) + "\n";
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
    sha256: createHash("sha256").update(body).digest("hex"),
  };
  writeFileSync(manifestFile + ".tmp", JSON.stringify(manifest, null, 1) + "\n");
  renameSync(manifestFile + ".tmp", manifestFile);
  return { file, counts, total: places.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const osm = JSON.parse(readFileSync(OSM_FILE, "utf8"));
  const written = existsSync(WRITTEN_FILE) ? JSON.parse(readFileSync(WRITTEN_FILE, "utf8")) : { area: areaId, model: MODEL, spentMicroUsd: 0, updatedAt: null, failures: {}, places: {} };
  const save = () => {
    written.updatedAt = new Date().toISOString();
    writeFileSync(WRITTEN_FILE + ".tmp", JSON.stringify(written, null, 1) + "\n");
    renameSync(WRITTEN_FILE + ".tmp", WRITTEN_FILE);
  };

  if (!BUILD_ONLY) {
    const key = apiKey();
    if (!key) throw new Error("No ANTHROPIC_API_KEY in the environment or .dev.vars");
    const client = new Anthropic({ apiKey: key, maxRetries: 2, timeout: 120000 });
    const todo = osm.places.filter((p) => !written.places[p.id]).slice(0, LIMIT);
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
  await recordManifest(`places-cards-${areaId}`, { label: `Place cards for ${AREA_BOUNDS[areaId]?.name ?? areaId}: OpenStreetMap places with facts and descriptions written by AI from cited web pages`, sourceUrl: osm.sourceUrl, license: `${OSM_LICENCE}. Descriptions are NestQ's own wording, written by ${written.model} from the cited pages.`, retrievedAt: written.updatedAt ?? osm.retrievedAt, observedAt: `OpenStreetMap ${osm.retrievedAt}; web pages on each place's written date`, file: built.file, rows: built.total });
  console.log(`Built ${built.file}: ${built.total} places`, built.counts, `total spent $${(written.spentMicroUsd / 1e6).toFixed(3)}`);
}
