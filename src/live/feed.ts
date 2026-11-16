/**
 * @summary Shared plumbing for live public feeds (brief 04 §F, §D): one polite poller.
 * Syntax: `pollFeed` returns a stop function; `AbortController` cancels an in-flight request;
 *   `HttpError` carries the status so 429/5xx can be told apart from a parse error.
 * Logic: 1) a feed only runs while the tab is visible and the caller's `isActive()` is true (the
 *   map is on screen); 2) every request waits for a tab-wide slot so the whole page stays under
 *   one live request per second; 3) a failure doubles the wait (up to 8×) and reports the feed
 *   as unavailable without touching the other feeds; 4) coming back to the tab or scrolling the
 *   map into view triggers an immediate refresh if the last one is older than the interval.
 * Connection: weather.ts, mbta.ts and bluebikes.ts supply `load`; useLiveCity.ts owns the
 *   pollers. Nothing here writes to the NestQ API or the snapshot.
 */
import { isRecord } from "../data/safe";
export class HttpError extends Error {
  status: number;
  constructor(status: number) {
    super("HTTP " + status);
    this.status = status;
  }
}
/**
 * @summary Fetches JSON from a public feed with a timeout and basic checks.
 * Syntax: `cache: "no-cache"` makes the browser revalidate with If-Modified-Since /
 *   If-None-Match itself, so an unchanged feed costs a 304 and no body; `AbortSignal.any` stops
 *   on the 12 s timeout or the poller's own signal; `response.json()` rejects on bad JSON.
 * Logic: a non-2xx status throws HttpError; a body that is not JSON, or is JSON but not an
 *   object (a bare string, number, array or null), throws too. Each loader then checks the
 *   fields it needs. Every throw is caught by pollFeed below and shown as "Data unavailable"
 *   for that feed only (security review F6).
 * Connection: weather.ts, mbta.ts and bluebikes.ts call this for every request.
 */
export async function getJson<T>(url: string, signal: AbortSignal, headers?: Record<string, string>): Promise<T> {
  const response = await fetch(url, {
    cache: "no-cache",
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!response.ok) throw new HttpError(response.status);
  const body: unknown = await response.json();
  if (!isRecord(body)) throw new Error("Feed did not return a JSON object");
  return body as T;
}
const MIN_GAP_MS = 1100;
let nextSlot = 0;
/** Resolves when this tab may send its next live request (requests are spaced ≥ 1.1 s apart). */
function slot(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + MIN_GAP_MS;
  return new Promise((resolve) => setTimeout(resolve, at - now));
}
/**
 * @summary Starts one polite polling loop for a feed and returns `{ stop, wake }`.
 * Syntax: generic `<T>` is the feed's data type; `2 ** failures` is exponential backoff;
 *   `ReturnType<typeof setTimeout>` types the timer in both browser and Node typings.
 * Logic: each run skips while hidden/inactive, waits for a tab-wide slot, loads, then reschedules
 *   at everyMs × 2^failures (failures capped at 3, so ≤ 8×). `wake` reruns early once overdue.
 * Connection: useLiveCity.ts `run()` wraps every feed in this; stop() aborts in-flight requests.
 */
export function pollFeed<T>(options: {
  load: (signal: AbortSignal) => Promise<T>;
  everyMs: number;
  isActive: () => boolean;
  onData: (data: T) => void;
  onError: (error: unknown) => void;
}): { stop: () => void; wake: () => void } {
  let stopped = false,
    timer: ReturnType<typeof setTimeout> | undefined,
    failures = 0,
    running = false,
    lastRun = 0;
  const controller = new AbortController();
  const schedule = (ms: number) => {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(run, ms);
  };
  const run = async () => {
    if (stopped || running) return;
    // Hidden tab or off-screen map: do nothing now; `wake` restarts the loop.
    if (document.hidden || !options.isActive()) return;
    running = true;
    try {
      await slot();
      if (stopped) return;
      lastRun = Date.now();
      options.onData(await options.load(controller.signal));
      failures = 0;
    } catch (error) {
      if (stopped || controller.signal.aborted) return;
      failures = Math.min(failures + 1, 3);
      options.onError(error);
    } finally {
      running = false;
    }
    schedule(options.everyMs * 2 ** failures);
  };
  const wake = () => {
    if (stopped || document.hidden || !options.isActive()) return;
    schedule(Math.max(0, options.everyMs * 2 ** failures - (Date.now() - lastRun)));
  };
  document.addEventListener("visibilitychange", wake);
  schedule(0);
  return {
    wake,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", wake);
    },
  };
}
/**
 * @summary Whether live feeds may run in this tab.
 * Syntax: `?live=on|off` in the URL wins, then `localStorage["nestq-live"]`, default on.
 * Logic: the Playwright suite stores "off" so ordinary specs never call third-party APIs or
 *   depend on today's weather; the live specs switch it on and mock every host.
 * Connection: read once by useLiveCity.ts; playwright.config.ts sets the stored value.
 */
export function liveEnabled(): boolean {
  const fromUrl = new URLSearchParams(window.location.search).get("live");
  if (fromUrl === "on" || fromUrl === "off") return fromUrl === "on";
  try {
    return localStorage.getItem("nestq-live") !== "off";
  } catch {
    return true;
  }
}
