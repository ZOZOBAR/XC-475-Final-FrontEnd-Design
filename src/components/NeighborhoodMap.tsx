import { lazy, Suspense, type ComponentProps } from "react";
import { GeographyMap } from "./GeographyMap";
import { mapVersion, webglSupported } from "../data/mapVersion";
import { ErrorBoundary } from "./ErrorBoundary";
/**
 * @summary One import for every screen: renders CityMap (v2) or GeographyMap (v1) with identical props.
 * Syntax: `lazy(() => import(...))` splits maplibre-gl into its own chunk so pages that render the
 *   flat map never download it; `ComponentProps<typeof GeographyMap>` reuses the existing prop type.
 * Logic: pick the version from the URL/storage flag; fall back to v1 when WebGL is unavailable.
 * Connection: screens.tsx and NeighborhoodBackend.tsx import this instead of GeographyMap, so the
 *   swap needed no other changes. Specs select a version with `?map=v1` or `?map=v2`.
 */
/**
 * @summary What the map area shows when the map itself throws (docs/security-review.md F2).
 * Syntax: a plain section with the same class and label as the real map panel, `role="alert"`
 *   text, and a button that calls the boundary's `retry` to mount the map again.
 * Logic: say the map could not be shown and that its data is unavailable; never invent a map.
 *   The rest of the page (cards, filters, navigation) keeps working.
 * Connection: passed as `fallback` to the ErrorBoundary in NeighborhoodMap below.
 */
function MapUnavailable({ retry }: { retry: () => void }) {
  return (
    <section className="geography-panel" aria-label="Real Boston neighborhood map">
      <p role="alert">
        The map could not be shown. Data unavailable. <button onClick={retry}>Retry map</button>
      </p>
    </section>
  );
}
const CityMap = lazy(() =>
  import("./CityMap").then((m) => ({ default: m.CityMap })),
);
export function NeighborhoodMap(props: ComponentProps<typeof GeographyMap>) {
  // Syntax: the boundary wraps whichever map is chosen; `fallback` receives its `retry`.
  // Logic: a crash inside either map (bad data, WebGL loss, a chunk that failed to load) is
  //   contained here instead of taking the whole page down.
  // Connection: ErrorBoundary.tsx; MapUnavailable above.
  return (
    <ErrorBoundary label="map" fallback={(retry) => <MapUnavailable retry={retry} />}>
      {mapVersion() !== "v2" || !webglSupported() ? (
        <GeographyMap {...props} />
      ) : (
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
      )}
    </ErrorBoundary>
  );
}
