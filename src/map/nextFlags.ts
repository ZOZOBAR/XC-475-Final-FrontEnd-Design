import { nextConfig, type AreaConfig, type FeatureId, type LayerId, type NextConfig, type Tier } from "./nextConfig";
import { lastRemote } from "./remoteSwitch";

/**
 * @summary Resolves the owner config plus Ved's URL overrides into the flags one visit runs with.
 * Syntax: `resolveFlags(config, search)` is pure (a config object and a query string in, a plain
 *   object out); `nextFlags()` calls it once per page with the real URL and caches the result.
 * Logic: the master switch comes from the config (VITE_MAP_NEXT=on at build time) or from
 *   ?map=next for one visit. ?tier=full|lite lowers or raises the tier cap (never above the
 *   config's maxTier unless the config allows it). ?layers=a,b forces layers on, ?layers=-a
 *   forces them off. ?wx=snow|rain|fog|cloudy and ?fail=<layer>|chunk|context|slow exist only to
 *   test the weather layers and the fallback; nothing in the UI mentions any of them.
 * Connection: CityMap.tsx asks `nextFlags().on` before mounting src/map/MapNext.tsx; the tier
 *   logic (tiers.ts) and the three.js host read `tierCap`, `layers` and `fail`.
 */
export type NextFlags = {
  on: boolean;
  /** True when ?map=next asked for the upgrade: the owner's remote off switch does not apply to that visit. */
  forced: boolean;
  tierCap: Tier;
  features: Record<FeatureId, boolean>;
  layers: Record<LayerId, boolean>;
  /** Test-only weather override for the 3D weather and sky layers. */
  weather: "snow" | "rain" | "fog" | "cloudy" | "clear" | null;
  /** ?time=day|dusk|night|auto: the hour the map opens in for this visit (null = the stored or default choice). */
  time: "auto" | "day" | "dusk" | "night" | null;
  /** Where aircraft come from: the live route, nothing, or (tests only, ?planes=sample) fixed sample paths. */
  planes: "live" | "sample" | "off";
  /** Test-only failure to force: a layer id, "chunk", "context" or "slow". */
  fail: string | null;
  areas: AreaConfig[];
  config: NextConfig;
};
const tierRank: Record<Tier, number> = { simplified: 0, lite: 1, full: 2 };

export function resolveFlags(config: NextConfig, search: string, viewportWidth = Infinity): NextFlags {
  const q = new URLSearchParams(search);
  /* Syntax: three inputs, strongest first. Logic (RUN-overnight safety net 2): ?map=classic gives
     the old map for this visit and ?map=next the new one, whatever the build says; otherwise the
     build's default applies unless the owner's remote switch said "off" the last time this
     browser looked (remoteSwitch.ts keeps that answer in localStorage and refreshes it on every
     page load). Connection: src/map/remoteSwitch.ts, public/site-flags.json. */
  const asked = q.get("map");
  const on = asked === "classic" ? false : asked === "next" ? true : config.enabled && lastRemote() !== "off";
  const askedTier = q.get("tier");
  const tierCap: Tier =
    askedTier === "lite" || askedTier === "simplified" ? askedTier : askedTier === "full" ? "full" : config.maxTier;
  const layers = { ...config.layers };
  for (const raw of (q.get("layers") ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const off = raw.startsWith("-");
    const id = (off ? raw.slice(1) : raw) as LayerId;
    if (id in layers) layers[id] = !off;
  }
  const wx = q.get("wx");
  const time = q.get("time");
  return {
    on,
    tierCap: tierRank[tierCap] > tierRank[config.maxTier] && askedTier !== "full" ? config.maxTier : tierCap,
    forced: asked === "next",
    /* Brief 21. Syntax: `viewportWidth` defaults to Infinity, so a caller without a window keeps the
       switch. Logic: ?areas=one gives one area at a time for this visit (Ved's before / after
       checks); a phone-width screen (under 700 px, the same line tiers.ts uses to start phones in
       lite) also keeps one area, so a phone never downloads the other four areas' outlines.
       Connection: MapNext.tsx (indexes, city host) and CityMap.tsx (which footprints to fetch). */
    features: {
      ...config.features,
      allAreasAtOnce: config.features.allAreasAtOnce && q.get("areas") !== "one" && viewportWidth >= 700,
    },
    layers,
    weather: wx === "snow" || wx === "rain" || wx === "fog" || wx === "cloudy" || wx === "clear" ? wx : null,
    time: time === "auto" || time === "day" || time === "dusk" || time === "night" ? time : null,
    planes: q.get("planes") === "sample" ? "sample" : q.get("planes") === "off" ? "off" : config.planes.source,
    fail: q.get("fail"),
    areas: config.areas.filter((a) => a.enabled),
    config,
  };
}

let cached: NextFlags | null = null;
/** Syntax: module-level cache. Logic: the URL is read once, so the flags cannot change mid-visit. */
export function nextFlags(): NextFlags {
  return (cached ??= resolveFlags(nextConfig, typeof window === "undefined" ? "" : window.location.search, typeof window === "undefined" ? Infinity : window.innerWidth));
}

/** Syntax: a bounds test on [lng, lat]. Logic: which enabled area, if any, a point belongs to.
 *  Connection: MapNext uses it to decide when to load an area's data and 3D layers. */
export function areaAt(flags: NextFlags, lng: number, lat: number): AreaConfig | null {
  // The boxes of neighbours overlap (Fenway and Back Bay share a strip): the nearest centre wins.
  const inside = flags.areas.filter((a) => lng >= a.bounds[0] && lng <= a.bounds[2] && lat >= a.bounds[1] && lat <= a.bounds[3]);
  const far = (a: AreaConfig) => Math.hypot((a.center[0] - lng) * 0.74, a.center[1] - lat);
  return inside.sort((a, b) => far(a) - far(b))[0] ?? null;
}
