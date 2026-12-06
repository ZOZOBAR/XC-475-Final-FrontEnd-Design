import { useMemo, useState } from "react";
import type { DemoContext } from "../screens";
import { demoAreas } from "../data/demo";
import { NeighborhoodMap } from "../components/NeighborhoodMap";
import { ServiceSummary, readAnswers } from "../HomeStory";
import { HomeCard } from "./HomeCard";
import { InfoTip, StatusCard } from "../components/BrandUi";
import { StaggerList, StaggerItem, useAfterFirstPaint } from "../motion/MotionParts";

/**
 * @summary Explore / "Homes for you" (Figma 03 · Explore, node 675:231).
 * Syntax: function component; `sort`, `showFilters` and `shown` are local UI state.
 * Logic (v4.1, Dec 6): header → status card (your answers or the count) → toolbar (sort pills,
 *   ⓘ data note, More filters) → list on the left, the 3D city map on the right. Only six homes
 *   show at first; "Show more" adds six at a time.
 * Connection: App.tsx renders it for the "explore" screen. Homes come from context.visible (already
 *   filtered by App preferences). The map is the existing NeighborhoodMap (3D CityMap).
 */
export function ExplorePage(context: DemoContext) {
  const { visible, preferences, updatePreferences, navigate } = context;
  const [sort, setSort] = useState("match");
  const [showFilters, setShowFilters] = useState(false);
  const [shown, setShown] = useState(6);
  const hasAnswers = !!readAnswers();
  const mapReady = useAfterFirstPaint();

  /* Syntax: useMemo copies then sorts. Logic: "Best match" keeps App's order. Connection: list. */
  const homes = useMemo(() => {
    const list = [...visible];
    if (sort === "rent") list.sort((a, b) => a.rent - b.rent);
    if (sort === "beds") list.sort((a, b) => b.beds - a.beds);
    return list;
  }, [visible, sort]);

  return (
    <main className="page explore-page-v3">
      {/* Section: page header */}
      <header className="page-header">
        <h1>{hasAnswers ? "Homes for you" : "Explore Boston rentals"}</h1>
        <p className="supporting-text">
          {hasAnswers
            ? "Picked from your four answers. Change anything below."
            : "Pick an area and a budget, then compare what you find."}
        </p>
      </header>

      {/* Section: status card. With saved answers it is ServiceSummary (chips + Edit answers);
          first-time visitors get the same card with just the count. Connection: HomeStory.tsx. */}
      {hasAnswers ? (
        <ServiceSummary context={context} />
      ) : (
        <StatusCard
          icon="house"
          label="Results"
          title={visible.length + " homes in " + (preferences.area === "All areas" ? "four areas" : preferences.area)}
        >
          <p className="supporting-text">Use the filters to narrow it down.</p>
        </StatusCard>
      )}

      {/* Section: toolbar. Syntax: three aria-pressed pills replace the old <select>.
          Logic: sort is one tap; the data caveats sit behind ⓘ instead of a visible tag (v4.1).
          Connection: `sort` state → the useMemo list above. */}
      <div className="explore-toolbar explore-toolbar-v41">
        <div className="sort-pills" role="group" aria-label="Sort homes">
          {([["match", "Best match"], ["rent", "Lowest rent"], ["beds", "Most bedrooms"]] as const).map(([id, label]) => (
            <button key={id} className="pill" aria-pressed={sort === id} onClick={() => setSort(id)}>
              {label}
            </button>
          ))}
        </div>
        <InfoTip label="About these listings">
          Real posts from September 2026 (MAPC), not live availability. Photos show the area, not
          the unit. Commute times and whether a city record matches the exact unit are not verified.
        </InfoTip>
        <button
          className="btn btn-secondary toolbar-filter"
          aria-expanded={showFilters}
          onClick={() => setShowFilters(!showFilters)}
        >
          {showFilters ? "Hide filters" : "More filters"}
        </button>
      </div>

      {/* Section: filters, folded by default */}
      {showFilters && (
        <section className="filter-panel" aria-label="Filters">
          <label className="form-field">
            <span>Area</span>
            <select
              value={preferences.area}
              onChange={(e) => updatePreferences({ area: e.target.value })}
            >
              {demoAreas.map((a) => (
                <option key={a} value={a}>{a === "All areas" ? "All areas" : a}</option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Up to</span>
            <select
              value={preferences.budget}
              onChange={(e) => updatePreferences({ budget: Number(e.target.value) })}
            >
              {/* A typed budget from the service (e.g. 2,750) is added so the select can show it. */}
              {[...new Set([1500, 2000, 2500, 3000, 3500, 4000, 5000, 20000, preferences.budget])]
                .sort((x, y) => x - y)
                .map((b) => (
                <option key={b} value={b}>{b >= 20000 ? "Any rent" : "$" + b.toLocaleString()}</option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Bedrooms</span>
            <select
              value={preferences.beds}
              onChange={(e) => updatePreferences({ beds: Number(e.target.value) })}
            >
              <option value={0}>Any</option>
              <option value={1}>1+</option>
              <option value={2}>2+</option>
              <option value={3}>3+</option>
            </select>
          </label>
          {/* Syntax: a native date input. Logic: move-in left the service on Dec 5 (one tap per
              question), so it is set here. Connection: preferences.moveIn (App state). */}
          <label className="form-field">
            <span>Move-in date</span>
            <input
              type="date"
              value={preferences.moveIn}
              onChange={(e) => updatePreferences({ moveIn: e.target.value })}
            />
          </label>
          <button className="text-link" onClick={context.resetPreferences}>
            Reset filters
          </button>
        </section>
      )}

      {/* Section: results and map, or an empty state */}
      {homes.length ? (
        <div className="explore-split">
          <StaggerList
            className="result-column"
            label={homes.length + " homes"}
            replayKey={sort}
          >
            {homes.slice(0, shown).map((home) => (
              <StaggerItem key={home.id}>
                <HomeCard home={home} context={context} />
              </StaggerItem>
            ))}
            {shown < homes.length && (
              <button
                className="btn btn-secondary"
                onClick={() => setShown(shown + 6)}
              >
                Show {Math.min(6, homes.length - shown)} more homes
              </button>
            )}
          </StaggerList>
          <aside className="map-column" aria-label="Map">
            {mapReady && (
            <NeighborhoodMap
              area={preferences.area}
              onAreaChange={context.setAreaFilter}
              homes={visible}
              selectedHomeId={context.home.id}
              onHomeSelect={(id) => {
                context.select(id);
                document
                  .querySelector(`[data-home-id="${id}"]`)
                  ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
              }}
              onHomeOpen={(id) => {
                context.select(id);
                navigate("property");
              }}
            />
            )}
          </aside>
        </div>
      ) : (
        <section className="empty-panel">
          <h2>Let's widen the map.</h2>
          <p className="supporting-text">No homes match all your answers. Try a higher budget or another area.</p>
          <button className="btn btn-primary" onClick={context.resetPreferences}>
            Reset demo filters
          </button>
        </section>
      )}

    </main>
  );
}
