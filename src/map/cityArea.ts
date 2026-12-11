import type { AreaConfig } from "./nextConfig";

/**
 * @summary The whole city as one "area" for the 3D scene when every area is drawn at once (brief 21).
 * Syntax: a plain function from the enabled areas to one AreaConfig; `Math.min(...list)` spreads
 *   an array into arguments. `CITY_ID` is the id layers test for.
 * Logic: the three.js host places its scene at an area's centre and several layers work inside an
 *   area's bounds (water, trees, birds' roofs, buses, bikes, the shadow ground). With all five areas
 *   drawn, the host gets this one box around all of them instead, so it is built once and never
 *   rebuilt when the camera moves from one area to the next. Its centre is the middle of the box
 *   (the farthest building is under 5 km from it, well inside 32-bit float precision at street
 *   level). It carries the landmark (the ballpark) of whichever area has one, and no tour.
 * Connection: MapNext.tsx hands it to three/host.ts; host.ts makes the sun's shadow box follow the
 *   camera for it; layers that need "the area" read ctx.area as before. Nothing in nextConfig.ts.
 */
export const CITY_ID = "city";

export function cityArea(areas: AreaConfig[]): AreaConfig {
  const w = Math.min(...areas.map((a) => a.bounds[0])),
    s = Math.min(...areas.map((a) => a.bounds[1])),
    e = Math.max(...areas.map((a) => a.bounds[2])),
    n = Math.max(...areas.map((a) => a.bounds[3]));
  return {
    id: CITY_ID,
    name: "Boston",
    enabled: true,
    center: [(w + e) / 2, (s + n) / 2],
    bounds: [w, s, e, n],
    zips: [...new Set(areas.flatMap((a) => a.zips))],
    focusZoom: Math.min(...areas.map((a) => a.focusZoom)),
    landmarkFootprint: areas.find((a) => a.landmarkFootprint)?.landmarkFootprint ?? null,
    tour: [],
  };
}
