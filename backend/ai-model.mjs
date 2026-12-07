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
 *   The model name, the answer limit and the prices are settings, not code. Any failure
 *   (network, rate limit, bad key, refusal) is returned as `{ ok: false, outcome }`, never
 *   thrown, so the caller always has a fallback path. The key and the prompt are never logged.
 * Connection: backend/ai-review.mjs. Settings: wrangler.toml [vars] AI_MODEL, AI_MAX_OUTPUT_TOKENS,
 *   AI_PRICE_*; secret ANTHROPIC_API_KEY (set with `wrangler secret put`, never in the repo).
 */
export const DEFAULT_MODEL = "claude-haiku-5-5";
export const DEFAULT_MAX_OUTPUT_TOKENS = 400;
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
  return Math.ceil((u.input_tokens ?? 0) * p.input + (u.output_tokens ?? 0) * p.output + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite + (u.cache_read_input_tokens ?? 0) * p.cacheRead);
}

/**
 * @summary Sends one request and returns the text, or why there is none.
 * Syntax: `{ system, user, maxTokens }` in; `{ ok, text, outcome, usage, model }` out.
 *   `block.type === "text"` picks the written answer out of the response's content blocks.
 * Logic: `stop_reason` "refusal" or "max_tokens" (a cut-off answer) is not a usable answer.
 *   SDK errors are caught by class, not by message text.
 * Connection: env.AI_MODEL_CLIENT replaces the network call in tests.
 */
export async function callModel(env, { system, user, maxTokens }) {
  const model = env.AI_MODEL || DEFAULT_MODEL;
  const max_tokens = Math.min(num(maxTokens, DEFAULT_MAX_OUTPUT_TOKENS), num(env.AI_MAX_OUTPUT_TOKENS, DEFAULT_MAX_OUTPUT_TOKENS));
  if (typeof env.AI_MODEL_CLIENT === "function") return env.AI_MODEL_CLIENT({ system, user, maxTokens: max_tokens, model });
  try {
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 20000 });
    const response = await client.messages.create({
      model,
      max_tokens,
      thinking: { type: "disabled" },
      output_config: { effort: "low" },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
    });
    const text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("").trim();
    if (response.stop_reason === "refusal") return { ok: false, outcome: "refusal", usage: response.usage, model };
    if (response.stop_reason === "max_tokens") return { ok: false, outcome: "max_tokens", usage: response.usage, model };
    return { ok: true, text, usage: response.usage, model };
  } catch (error) {
    const outcome = error instanceof Anthropic.RateLimitError ? "rate_limited" : error instanceof Anthropic.AuthenticationError ? "auth" : "error";
    return { ok: false, outcome, usage: null, model };
  }
}
