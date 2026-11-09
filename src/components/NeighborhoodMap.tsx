import { lazy, Suspense, type ComponentProps } from "react";
import { GeographyMap } from "./GeographyMap";
import { mapVersion, webglSupported } from "../data/mapVersion";
/**
 * @summary One import for every screen: renders CityMap (v2) or GeographyMap (v1) with identical props.
 * Syntax: `lazy(() => import(...))` splits maplibre-gl into its own chunk so pages that render the
 *   flat map never download it; `ComponentProps<typeof GeographyMap>` reuses the existing prop type.
 * Logic: pick the version from the URL/storage flag; fall back to v1 when WebGL is unavailable.
 * Connection: screens.tsx and NeighborhoodBackend.tsx import this instead of GeographyMap, so the
 *   swap needed no other changes. Specs select a version with `?map=v1` or `?map=v2`.
 */
const CityMap = lazy(() =>
  import("./CityMap").then((m) => ({ default: m.CityMap })),
);
export function NeighborhoodMap(props: ComponentProps<typeof GeographyMap>) {
  if (mapVersion() !== "v2" || !webglSupported())
    return <GeographyMap {...props} />;
  return (
    <Suspense
      fallback={
        <section
          className="geography-panel"
          aria-label="Real Boston neighborhood map"
        >
          <p role="status">Loading the city map…</p>
        </section>
      }
    >
      <CityMap {...props} />
    </Suspense>
  );
}
