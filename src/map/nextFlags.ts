import { nextConfig, type AreaConfig, type FeatureId, type LayerId, type NextConfig, type Tier } from "./nextConfig";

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

export function resolveFlags(config: NextConfig, search: string): NextFlags {
  const q = new URLSearchParams(search);
  const on = config.enabled || q.get("map") === "next";
  const asked = q.get("tier");
  const tierCap: Tier =
    asked === "lite" || asked === "simplified" ? asked : asked === "full" ? "full" : config.maxTier;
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
    tierCap: tierRank[tierCap] > tierRank[config.maxTier] && asked !== "full" ? config.maxTier : tierCap,
    features: { ...config.features },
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
  return (cached ??= resolveFlags(nextConfig, typeof window === "undefined" ? "" : window.location.search));
}

/** Syntax: a bounds test on [lng, lat]. Logic: which enabled area, if any, a point belongs to.
 *  Connection: MapNext uses it to decide when to load an area's data and 3D layers. */
export function areaAt(flags: NextFlags, lng: number, lat: number): AreaConfig | null {
  return flags.areas.find((a) => lng >= a.bounds[0] && lng <= a.bounds[2] && lat >= a.bounds[1] && lat <= a.bounds[3]) ?? null;
}
