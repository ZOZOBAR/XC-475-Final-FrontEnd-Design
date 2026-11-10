/**
 * @summary Chooses which map component renders: the Leaflet map (v1) or the MapLibre city map (v2).
 * Syntax: `new URLSearchParams(window.location.search)` reads `?map=`; try/catch guards storage that
 *   browsers may block; `document.createElement("canvas").getContext("webgl2")` probes WebGL.
 * Logic: `?map=v1|v2` wins, then `localStorage["nestq-map"]`, then the default. The default is
 *   "v2" (flipped in this release); v1 stays reachable for one release. When WebGL is missing the
 *   caller falls back to v1 and logs once, so the core map never blocks on the 3D view.
 * Connection: NeighborhoodMap.tsx calls these before rendering; Playwright specs use `?map=`.
 */
export type MapVersion = "v1" | "v2";
export const defaultMapVersion: MapVersion = "v2";
export function mapVersion(): MapVersion {
  const fromUrl = new URLSearchParams(window.location.search).get("map");
  if (fromUrl === "v1" || fromUrl === "v2") return fromUrl;
  try {
    const stored = localStorage.getItem("nestq-map");
    if (stored === "v1" || stored === "v2") return stored;
  } catch {
    /* Optional storage. */
  }
  return defaultMapVersion;
}
let supported: boolean | null = null;
/**
 * @summary True when the browser can create a WebGL context (needed by the v2 MapLibre map).
 * Syntax: `getContext("webgl2") || getContext("webgl")` tries both; `?.` skips the context
 *   release when unsupported; the module-level `supported` caches the answer.
 * Logic: probe once, release the test context, log once when unavailable, false on any error.
 * Connection: NeighborhoodMap.tsx renders GeographyMap (v1) instead of CityMap when this is false.
 */
export function webglSupported(): boolean {
  // Probe once per page: every probe creates a GL context and browsers cap how many may exist.
  if (supported !== null) return supported;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    supported = Boolean(gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    if (!supported)
      console.info("NestQ map: WebGL unavailable, showing the flat map instead.");
  } catch {
    supported = false;
  }
  return supported;
}
