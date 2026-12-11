import type { Tier } from "./nextConfig";

/**
 * @summary The tier decisions and the frame-rate watchdog, as plain functions (no browser APIs).
 * Syntax: `startTier` maps device facts to a tier; `watchdogStep` is a reducer: the old state and
 *   one fps reading in, the new state and at most one action out.
 * Logic:
 *   Start safe: no WebGL2, a software renderer, a small or low-memory device, or reduced motion
 *   start in "lite", so three.js is never downloaded for them.
 *   Watchdog, the whole visit: readings arrive once a second while the map is drawing. After
 *   LOW_SECONDS consecutive readings under LOW_FPS it takes ONE step down, then waits
 *   COOL_SECONDS before it may take another (hysteresis, so it cannot flicker). Steps, in order:
 *   switch off the most expensive live three.js layer, then the next, ... then drop to "lite",
 *   then to "simplified". It never climbs back in the same visit.
 * Connection: MapNext.tsx feeds it from a requestAnimationFrame counter and carries out the
 *   action; each three.js layer declares the `cost` used for the ordering.
 */
export type DeviceFacts = {
  webgl2: boolean;
  renderer: string;
  reducedMotion: boolean;
  deviceMemoryGb: number | null;
  cores: number | null;
  viewportWidth: number;
};
export const softwareRenderer = (name: string) => /swiftshader|llvmpipe|software|basic render/i.test(name);

export function startTier(facts: DeviceFacts, cap: Tier): Tier {
  if (cap !== "full") return cap;
  if (!facts.webgl2 || softwareRenderer(facts.renderer) || facts.reducedMotion) return "lite";
  if (facts.deviceMemoryGb !== null && facts.deviceMemoryGb < 4) return "lite";
  if (facts.cores !== null && facts.cores < 4) return "lite";
  if (facts.viewportWidth < 700) return "lite";
  return "full";
}

export const LOW_FPS = 30;
export const LOW_SECONDS = 3;
export const COOL_SECONDS = 4;

export type WatchdogState = {
  tier: Tier;
  /** Live three.js layers, most expensive first. */
  layers: { id: string; cost: number }[];
  lowRun: number;
  cooling: number;
};
export type WatchdogAction =
  | { type: "disable-layer"; id: string }
  | { type: "drop"; to: Tier }
  | null;

export const watchdogStart = (tier: Tier, layers: { id: string; cost: number }[]): WatchdogState => ({
  tier,
  layers: [...layers].sort((a, b) => b.cost - a.cost),
  lowRun: 0,
  cooling: 0,
});

export function watchdogStep(state: WatchdogState, fps: number): { state: WatchdogState; action: WatchdogAction } {
  if (state.tier === "simplified") return { state, action: null };
  if (state.cooling > 0) return { state: { ...state, cooling: state.cooling - 1, lowRun: 0 }, action: null };
  const lowRun = fps < LOW_FPS ? state.lowRun + 1 : 0;
  if (lowRun < LOW_SECONDS) return { state: { ...state, lowRun }, action: null };
  const rest = { lowRun: 0, cooling: COOL_SECONDS };
  if (state.tier === "full" && state.layers.length > 0) {
    const [worst, ...others] = state.layers;
    return { state: { ...state, ...rest, layers: others }, action: { type: "disable-layer", id: worst.id } };
  }
  if (state.tier === "full") return { state: { ...state, ...rest, tier: "lite" }, action: { type: "drop", to: "lite" } };
  return { state: { ...state, ...rest, tier: "simplified" }, action: { type: "drop", to: "simplified" } };
}

/** Syntax: removes one layer from the watchdog's list. Logic: a layer that failed or was detached
 *  must not be "switched off" again later. Connection: MapNext calls it when a layer errors. */
export const watchdogForget = (state: WatchdogState, id: string): WatchdogState => ({
  ...state,
  layers: state.layers.filter((l) => l.id !== id),
});
