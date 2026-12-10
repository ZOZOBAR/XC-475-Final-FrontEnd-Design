/**
 * @summary Real aircraft over Boston for the map's planes layer, read from NestQ's own Worker.
 * Syntax: a tiny store outside React. `subscribe` + `getSnapshot` are the two functions
 *   React's `useSyncExternalStore` needs; the three.js layer calls `startPlanes()` and reads
 *   `planesNow()` each frame. `document.hidden` is true while the tab is in the background.
 * Logic (brief 17 D, "live or nothing"): ask GET /api/live/planes every 15 seconds while the
 *   layer is drawing and the tab is visible. The Worker answers from two open feeds and caches
 *   for 15 seconds, so a visitor never talks to the feed directly. Any failure (route missing,
 *   feed down, bad answer) sets status "unavailable" with no aircraft: the layer then draws
 *   nothing and the map shows no aircraft line. Nothing is ever made up.
 * Connection: backend/live-planes.mjs (the route); three/layers/planes.ts (draws them);
 *   MapNext.tsx (the credit line). Base address: VITE_API_BASE_URL, as every other call.
 */
export type LivePlane = { lat: number; lon: number; headingDeg: number | null; altitudeFt: number; speedKt: number | null; callsign: string | null };
export type PlanesState = {
  status: "idle" | "live" | "unavailable";
  planes: LivePlane[];
  /** When this browser received the list (performance.now(), ms): the layer glides from here. */
  receivedAt: number;
  source: { name: string; url: string; license: string } | null;
};
const POLL_MS = 15_000;
let state: PlanesState = { status: "idle", planes: [], receivedAt: 0, source: null };
const listeners = new Set<() => void>();
let timer: number | undefined;
let users = 0;

const set = (next: PlanesState) => {
  state = next;
  listeners.forEach((l) => l());
};
const ok = (p: unknown): p is LivePlane => {
  const v = p as LivePlane;
  return typeof v?.lat === "number" && typeof v.lon === "number" && typeof v.altitudeFt === "number";
};

async function ask() {
  if (typeof document !== "undefined" && document.hidden) return;
  try {
    const r = await fetch((import.meta.env.VITE_API_BASE_URL || "") + "/api/live/planes", { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error("planes " + r.status);
    const body = (await r.json()) as { status?: string; planes?: unknown[]; source?: PlanesState["source"] };
    const planes = Array.isArray(body.planes) ? body.planes.filter(ok) : [];
    if (body.status !== "live" || !body.source?.name) throw new Error("planes unavailable");
    set({ status: "live", planes, receivedAt: performance.now(), source: body.source });
  } catch {
    if (state.status !== "unavailable") set({ status: "unavailable", planes: [], receivedAt: 0, source: null });
  }
}

/** Starts asking (counted, so two users share one timer). Returns the matching stop. */
export function startPlanes(): () => void {
  if (users++ === 0) {
    void ask();
    timer = window.setInterval(ask, POLL_MS);
  }
  return () => {
    if (--users > 0) return;
    window.clearInterval(timer);
    set({ status: "idle", planes: [], receivedAt: 0, source: null });
  };
}
export const planesNow = () => state;
export const subscribePlanes = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
