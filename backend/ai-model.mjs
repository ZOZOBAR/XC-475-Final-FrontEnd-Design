import Anthropic from "@anthropic-ai/sdk";

/**
 * @summary The one place NestQ calls a language model, and where each call's cost is worked out.
 * Syntax: `new Anthropic({ apiKey })` is Anthropic's official SDK client; `messages.create`
 *   sends one request. `env` holds the Worker's settings and the secret key. `env.AI_MODEL_CLIENT`
 *   is a test-only replacement: a function with the same input and output as callModel().
 * Logic: one short, non-streaming request per review. The unchanging instructions go first in
 *   `system` and are marked for prompt caching (Haiku 5.5 caches a prefix of 512 tokens or
 *   more; a shorter one is simply not cached). Thinking is switched off and effort is low: the
 *   task is rewording a small packet, and thinking tokens would eat the short answer limit.
 *   (Haiku 5.5 thinks by default; `thinking: { type: "disabled" }` is accepted at effort low,
 *   medium and high.) `thinkingBlocks` in the result counts any thinking that came back anyway,
 *   so scripts/eval-ai.mjs can prove it is 0. The answer limit (900 tokens since brief 13) is
 *   headroom above the points and the 120 to 180-word answer the instructions ask for, not a target.
 *   The model name, the answer limit and the prices are settings, not code. Any failure
 *   (network, rate limit, bad key, refusal) is returned as `{ ok: false, outcome }`, never
 *   thrown, so the caller always has a fallback path. The key and the prompt are never logged.
 * Connection: backend/ai-review.mjs. Settings: wrangler.toml [vars] AI_MODEL, AI_MAX_OUTPUT_TOKENS,
 *   AI_PRICE_*; secret ANTHROPIC_API_KEY (set with `wrangler secret put`, never in the repo).
 */
export const DEFAULT_MODEL = "claude-haiku-5-5";
// Raised from 600 for brief 13: a box answer is 2 to 4 points plus a full answer of up to 180
// words, written as JSON. Still headroom, not a target; AI_MAX_OUTPUT_TOKENS can lower it.
export const DEFAULT_MAX_OUTPUT_TOKENS = 900;
// US dollars per million tokens for Claude Haiku 5.5, read from
// https://platform.claude.com/docs/en/about-claude/pricing on 2026-12-06 (prompts up to 100,000
// tokens; ours are about 1,500). Override with the AI_PRICE_* settings if the prices change.
export const DEFAULT_PRICES = Object.freeze({ input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 });

const num = (value, fallback) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback);

/** Syntax: token counts × price per million, in millionths of a dollar, rounded up.
 * Logic: `input_tokens` excludes cached tokens, which are billed at their own rates.
 * Connection: recorded in the D1 `usage` table and compared with AI_DAILY_BUDGET_USD. */
export function costMicroUsd(usage, env = {}) {
  const p = { input: num(env.AI_PRICE_INPUT_PER_MTOK, DEFAULT_PRICES.input), output: num(env.AI_PRICE_OUTPUT_PER_MTOK, DEFAULT_PRICES.output), cacheWrite: num(env.AI_PRICE_CACHE_WRITE_PER_MTOK, DEFAULT_PRICES.cacheWrite), cacheRead: num(env.AI_PRICE_CACHE_READ_PER_MTOK, DEFAULT_PRICES.cacheRead) };
  const u = usage ?? {};
  // Web search (brief 13 D): $10 per 1,000 searches on Anthropic's price list (Dec 8), so one
  // search is 10,000 millionths of a dollar; the result pages are billed as input tokens above.
  const searches = (u.server_tool_use?.web_search_requests ?? 0) * num(env.AI_PRICE_WEB_SEARCH_PER_1000, 10) * 1000;
  return Math.ceil((u.input_tokens ?? 0) * p.input + (u.output_tokens ?? 0) * p.output + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite + (u.cache_read_input_tokens ?? 0) * p.cacheRead + searches);
}

/**
 * @summary Sends one request and returns the text, or why there is none.
 * Syntax: `{ system, user, maxTokens, schema }` in; `{ ok, text, outcome, usage, model }` out.
 *   `block.type === "text"` picks the written answer out of the response's content blocks.
 *   `schema` (optional) is a JSON Schema; it is sent as `output_config.format` (structured
 *   outputs), so the text that comes back is JSON of that shape. Code still checks it.
 * Logic: `stop_reason` "refusal" or "max_tokens" (a cut-off answer) is not a usable answer:
 *   `ok` is false and there is no `text`. `cutText` carries the cut-off words only so the eval
 *   script can count them; no route reads it and it is never shown, stored or logged.
 *   SDK errors are caught by class, not by message text.
 * Connection: env.AI_MODEL_CLIENT replaces the network call in tests.
 */
/**
 * @summary Names why a model call failed, so the visitor can be told the right thing.
 * Syntax: `instanceof` checks against the SDK's error classes; `error.status` is the HTTP code.
 * Logic (Dec 8, Ved: "a rate-limit error falls back cleanly"): 429 (Anthropic's per-minute
 *   limits) and 529 (Anthropic overloaded) are "busy": a box keeps the records' points and the
 *   chat says it is busy and to try again in a moment. The SDK has already retried once.
 * Connection: callModel() and streamModel() below; chatRoute() in ai-chat.mjs reads "busy".
 */
export function errorOutcome(error) {
  if (error instanceof Anthropic.RateLimitError || error?.status === 429) return "rate_limited";
  if (error?.status === 529 || error?.error?.error?.type === "overloaded_error") return "overloaded";
  if (error instanceof Anthropic.AuthenticationError) return "auth";
  return "error";
}

export async function callModel(env, { system, user, maxTokens, schema }) {
  const model = env.AI_MODEL || DEFAULT_MODEL;
  const max_tokens = Math.min(num(maxTokens, DEFAULT_MAX_OUTPUT_TOKENS), num(env.AI_MAX_OUTPUT_TOKENS, DEFAULT_MAX_OUTPUT_TOKENS));
  if (typeof env.AI_MODEL_CLIENT === "function") return env.AI_MODEL_CLIENT({ system, user, maxTokens: max_tokens, model, schema });
  try {
    // 25 s (was 20): a box answer is longer than the old review (Ved approved longer waits, brief 13).
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25000 });
    const response = await client.messages.create({
      model,
      max_tokens,
      thinking: { type: "disabled" },
      output_config: schema ? { effort: "low", format: { type: "json_schema", schema } } : { effort: "low" },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
    });
    const text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("").trim();
    const thinkingBlocks = response.content.filter((block) => block.type === "thinking" || block.type === "redacted_thinking").length;
    if (response.stop_reason === "refusal") return { ok: false, outcome: "refusal", usage: response.usage, model, thinkingBlocks };
    if (response.stop_reason === "max_tokens") return { ok: false, outcome: "max_tokens", usage: response.usage, model, thinkingBlocks, cutText: text };
    return { ok: true, text, usage: response.usage, model, thinkingBlocks, maxTokens: max_tokens };
  } catch (error) {
    const outcome = errorOutcome(error);
    return { ok: false, outcome, usage: null, model };
  }
}

/**
 * @summary One streamed model turn for the chat, with tools; returns what the turn ended with.
 * Syntax: `client.messages.stream(...)` is the SDK's streaming call. `stream.on("text", fn)`
 *   hands over each piece of text as it arrives; `await stream.finalMessage()` resolves with
 *   the whole message (its content blocks, `stop_reason` and `usage`). `tools` is a list of
 *   `{ name, description, input_schema }`. `env.AI_MODEL_STREAM` is the test-only replacement.
 * Logic: the same settings as callModel(): thinking off, effort low, the fixed instructions
 *   (and the tool list, which the API places before them) marked for prompt caching. A turn is
 *   usable when it ended normally ("end_turn") or asked for tools ("tool_use"); a refusal, a
 *   cut-off turn or an SDK error is returned as `{ ok: false, outcome }`, never thrown. The
 *   tool inputs here are a few short fields, so they are not streamed early; the chat route
 *   checks every input before using it.
 * Connection: backend/ai-chat.mjs runs this in a loop of at most a few turns.
 */
export async function streamModel(env, { system, messages, tools, maxTokens, onText, onServerTool }) {
  const model = env.AI_MODEL || DEFAULT_MODEL;
  const max_tokens = Math.min(num(maxTokens, DEFAULT_MAX_OUTPUT_TOKENS), num(env.AI_MAX_OUTPUT_TOKENS, DEFAULT_MAX_OUTPUT_TOKENS));
  if (typeof env.AI_MODEL_STREAM === "function") return env.AI_MODEL_STREAM({ system, messages, tools, maxTokens: max_tokens, model, onText, onServerTool });
  try {
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25000 });
    const stream = client.messages.stream({
      model,
      max_tokens,
      thinking: { type: "disabled" },
      output_config: { effort: "low" },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      tools,
      messages,
    });
    stream.on("text", (delta) => onText?.(delta));
    // Brief 13 D: a server-side tool (web search) starting inside this turn. The chat stops
    // sending sentences live and drops any text written before the search.
    stream.on("streamEvent", (event) => {
      if (event.type === "content_block_start" && event.content_block?.type === "server_tool_use") onServerTool?.(event.content_block.name);
    });
    const message = await stream.finalMessage();
    const thinkingBlocks = message.content.filter((block) => block.type === "thinking" || block.type === "redacted_thinking").length;
    // "pause_turn": Anthropic paused its own search loop; the chat sends the turn back to resume.
    const usable = message.stop_reason === "end_turn" || message.stop_reason === "tool_use" || message.stop_reason === "pause_turn";
    return { ok: usable, outcome: usable ? null : (message.stop_reason ?? "error"), stopReason: message.stop_reason, content: message.content, usage: message.usage, model, thinkingBlocks };
  } catch (error) {
    const outcome = errorOutcome(error);
    return { ok: false, outcome, stopReason: null, content: [], usage: null, model, thinkingBlocks: 0 };
  }
}

