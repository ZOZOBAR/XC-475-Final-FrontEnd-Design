import { useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import type { DemoContext } from "../screens";
import { countTail, demoAreas, listingQuality, listingsSource, money, realListingsLine } from "../data/demo";
import { NeighborhoodMap } from "../components/NeighborhoodMap";
import { ServiceSummary, patchAnswers, readAnswers } from "../HomeStory";
import { HomeCard } from "./HomeCard";
import { Emoji, InfoTip, StatusCard } from "../components/BrandUi";
import { StaggerList, StaggerItem, useAfterFirstPaint } from "../motion/MotionParts";
import { flyBirdToShortlist } from "../motion/BirdFlight";

/**
 * @summary Explore / "Homes for you" (Figma 03 · Explore, node 675:231).
 * Syntax: function component; `sort`, `showFilters` and `shown` are local UI state.
 * Logic (v4.1, Dec 6): header → status card (your answers or the count) → toolbar (sort pills,
 *   ⓘ data note, More filters) → list on the left, the 3D city map on the right. Only six homes
 *   show at first; "Show more" adds six at a time.
 * Connection: App.tsx renders it for the "explore" screen. Homes come from context.visible (already
 *   filtered by App preferences). The map is the existing NeighborhoodMap (3D CityMap).
 */
/** Syntax: a module constant. Logic: the most pins the map draws before "Show more" adds cards.
 * Connection: `pins` in ExplorePage; the same number as EXPLORE_PAGE in src/screens.tsx. */
const MAP_PINS = 40;
export function ExplorePage(context: DemoContext) {
  const { visible, preferences, updatePreferences, navigate } = context;
  const [sort, setSort] = useState("match");
  const [showFilters, setShowFilters] = useState(false);
  const [shown, setShown] = useState(6);
  const hasAnswers = !!readAnswers();
  const mapReady = useAfterFirstPaint();
  /* Map width (Dec 6): `listW` is the list column in px, changed by dragging the handle; `wide`
     puts the map across the full width with the homes below it. Both are remembered. */
  const [listW, setListW] = useState(() => {
    try { return Math.min(760, Math.max(340, Number(localStorage.getItem("nestq-explore-list")) || 560)); } catch { return 560; }
  });
  const [wide, setWide] = useState(() => {
    try { return localStorage.getItem("nestq-explore-wide") === "1"; } catch { return false; }
  });
  const splitRef = useRef<HTMLDivElement>(null);
  /**
   * @summary Switch between side-by-side and full-width map with a smooth reflow.
   * Syntax: document.startViewTransition (where supported) animates between the two layouts;
   *   flushSync makes React apply the change inside the transition callback.
   * Logic: the map grows to the page width and the list moves below it, or back. No transition
   *   API (or reduced motion): the change happens at once.
   * Connection: the "Expand map" pill and the drag handle; CSS .explore-split.is-wide.
   */
  const changeWide = (next: boolean) => {
    const apply = () => flushSync(() => setWide(next));
    try { localStorage.setItem("nestq-explore-wide", next ? "1" : "0"); } catch { /* optional */ }
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) doc.startViewTransition(apply);
    else apply();
  };
  /**
   * @summary Drag handle between the list and the map.
   * Syntax: pointer capture keeps the drag going outside the handle; the width is a CSS variable.
   * Logic: dragging left widens the map (list 340–760 px); dragging the list below 300 px
   *   switches to the full-width map. Arrow keys move it 40 px for keyboard users.
   * Connection: .split-handle in the JSX below; --list-w in CSS §31.
   */
  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = splitRef.current?.getBoundingClientRect();
    if (!box) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    let last = listW;
    const move = (ev: PointerEvent) => {
      const w = ev.clientX - box.left;
      if (w < 300) return;
      last = Math.min(760, Math.max(340, w));
      setListW(last);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      try { localStorage.setItem("nestq-explore-list", String(last)); } catch { /* optional */ }
      if (ev.clientX - box.left < 300) changeWide(true);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  /* Syntax: useMemo copies then sorts. Logic: "Best match" keeps App's order. Connection: list. */
  const homes = useMemo(() => {
    const list = [...visible];
    if (sort === "rent") list.sort((a, b) => a.rent - b.rent);
    if (sort === "beds") list.sort((a, b) => b.beds - a.beds);
    return list;
  }, [visible, sort]);
  /**
   * @summary The homes drawn as map pins: the cards on screen, at least MAP_PINS, plus the selected home.
   * Syntax: useMemo over the sorted list; `some` checks whether the selected home is already in.
   * Logic: `visible` can hold all 640 listings. Dhruv's Explore drew pins for one page of results
   *   because drawing every match stalls the map (changes/ entry 08); the same rule is kept here.
   *   The list still pages six at a time (Siyu's design); the map shows the first 40 matches or
   *   every card on screen, whichever is more, and never drops the selected home's pin.
   * Connection: NeighborhoodMap `homes` below; `shown` and "Show more"; context.home (App.tsx).
   */
  const pins = useMemo(() => {
    const page = homes.slice(0, Math.max(shown, MAP_PINS));
    const selected = context.home;
    return page.some((h) => h.id === selected.id) || !homes.some((h) => h.id === selected.id) ? page : [selected, ...page];
  }, [homes, shown, context.home]);

  /**
   * @summary "A few more cost a little more": the homes that match everything except the budget.
   * Syntax: useMemo over all homes; `over` holds the ones in the chosen area and size that ask
   *   more than the budget, `next` is the first budget step that would include the cheapest one.
   * Logic (Dhruv, Dec 7): Fenway, 2+ bedrooms, up to $3,000 shows 2 homes, which reads like a
   *   data gap. It is not: 33 more Fenway homes of that size ask more than $3,000. When five or
   *   fewer homes match and others are only over budget, one line says how many and from what
   *   rent, with a button that raises the budget to the next step. Nothing is shown when the
   *   list is already long, when sample homes are on, or when nothing is over budget.
   * Connection: preferences and homes from App.tsx; budget steps match the "Up to" select below;
   *   patchAnswers() keeps the saved survey answers and the sentence in ServiceSummary in step.
   */
  const widen = useMemo(() => {
    if (context.examples || visible.length > 5 || preferences.budget >= 20000) return null;
    const over = context.homes.filter(
      (h) => h.rent > preferences.budget && h.beds >= preferences.beds && (preferences.area === "All areas" || h.area === preferences.area),
    );
    if (!over.length) return null;
    const lowest = Math.min(...over.map((h) => h.rent));
    const next = [2000, 2500, 3000, 3500, 4000, 5000, 20000].find((b) => b >= lowest && b > preferences.budget) ?? 20000;
    return { count: over.length, lowest, next };
  }, [context.examples, context.homes, visible.length, preferences.budget, preferences.beds, preferences.area]);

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
          /* Logic: when a filter hides homes (the default $3,000 budget does), the title says
             so: "387 of 640 homes · up to $3,000". With nothing hidden it is the plain total.
             Connection: countTail() in src/data/demo.ts; context.homes is every home offered. */
          title={visible.length + countTail(context.homes, preferences)}
        >
          {/* Syntax: one sentence; `title` gives the source on hover. Logic (brief 14 §B4, Jack): say
              up front that these are real listings and from when; sample homes never get this
              line. The full note stays behind the ⓘ in the toolbar below.
              Connection: realListingsLine / listingsSource in src/data/demo.ts (listing manifest). */}
          <p className="supporting-text">
            {!context.examples && (
              <>
                <strong className="real-note" title={listingsSource || undefined}>{realListingsLine}</strong>
                {" · "}
              </>
            )}
            Use the filters to narrow it down.
          </p>
          {/* Logic (brief 12): the persona panel is reachable without answering the questions.
              Connection: context.openPersona → src/components/PersonaPanel.tsx. */}
          <button className="text-link" onClick={context.openPersona}>See what NestQ thinks you want</button>
        </StatusCard>
      )}

      {/* Syntax: one line and one button, drawn only when `widen` (above) has something to say.
          Logic: tells the visitor that more homes of this size exist just above their budget, so
          a short list is not mistaken for missing data. Connection: .answer-tip (redesign.css §7). */}
      {widen && (
        <p className="answer-tip widen-tip">
          <span className="supporting-text">
            {widen.count} more {preferences.beds > 0 ? preferences.beds + "+ bedroom " : ""}{widen.count === 1 ? "home" : "homes"} in{" "}
            {preferences.area === "All areas" ? "these areas" : preferences.area} {widen.count === 1 ? "asks" : "ask"} more than {money(preferences.budget)}, from {money(widen.lowest)}.
          </span>{" "}
          <button
            className="text-link"
            onClick={() => {
              patchAnswers((a) => ({ ...a, budget: widen.next }));
              updatePreferences({ budget: widen.next });
            }}
          >
            {widen.next >= 20000 ? "Show homes at any rent" : "Show homes up to " + money(widen.next)}
          </button>
        </p>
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
        {/* Syntax: counts come from listing-quality.json and the list App holds; nothing is typed in.
            Logic: says what the list is (dated ads, matched to a City building, five areas), what was
            left out and why, that the map shows the first matches, and, when the listing service did
            not answer, that the packaged copy is on screen (this message used to be set but never
            shown). Connection: listingQuality (src/data/demo.ts), context.listingServiceMessage
            (App.tsx), MAP_PINS above. */}
        <InfoTip label="About these listings">
          {context.examples
            ? "Five illustrative sample homes for trying the flow. They are not real listings."
            : context.homes.length.toLocaleString("en-US") +
              " rental ads seen online in September 2026 (MAPC) in five areas, each matched to a City of Boston building record. This is a dated sample, not live availability. Across Boston " +
              (listingQuality.counts.total - listingQuality.counts.shown).toLocaleString("en-US") +
              " other ads are left out because the building could not be confirmed, the rent looked wrong, or the ad repeated another."}{" "}
          Photos show the area, not the unit. Walk times are routed on foot; there are no transit
          times yet. The map shows the first {MAP_PINS} matches; "Show more" adds the rest.
          {!context.examples && context.listingServiceMessage ? " " + context.listingServiceMessage : ""}
        </InfoTip>
        <button
          className="pill expand-pill"
          aria-pressed={wide}
          onClick={() => changeWide(!wide)}
        >
          {wide ? "Side by side" : "Expand map"}
        </button>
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
        <div
          ref={splitRef}
          className={"explore-split" + (wide ? " is-wide" : "")}
          style={{ "--list-w": listW + "px" } as CSSProperties}
        >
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
          {!wide && (
            <div
              className="split-handle"
              role="separator"
              aria-orientation="vertical"
              aria-label="Drag to resize the map"
              aria-valuemin={340}
              aria-valuemax={760}
              aria-valuenow={listW}
              tabIndex={0}
              onPointerDown={startDrag}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") { if (listW <= 340) changeWide(true); else setListW(Math.max(340, listW - 40)); }
                if (e.key === "ArrowRight") setListW(Math.min(760, listW + 40));
              }}
            />
          )}
          <aside className="map-column" aria-label="Map">
            {mapReady && (
            <NeighborhoodMap
              area={preferences.area}
              onAreaChange={context.setAreaFilter}
              /* Dec 11: `livingMap={false}` keeps this map classic (the living map stays on
                 Neighborhoods), so picking homes is not crowded by its tools.
                 Syntax: three props added in brief 14 §A. Logic: on Explore a click on empty map
                 never changes the area (the area is chosen in the filters), and the map's home card
                 gets the same save heart as the list, bird flight included.
                 Connection: CityMap.tsx props; context.saved / toggleSave from App.tsx. */
              areaClickChangesArea={false}
              livingMap={false}
              savedHomeIds={context.saved}
              onToggleSave={(id, heart) => {
                if (!context.saved.includes(id)) flyBirdToShortlist(heart);
                context.toggleSave(id);
              }}
              homes={pins}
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
          {/* Syntax: a 56 px decorative Fluent map above the heading. Logic (Dec 7 emoji map, row 7):
              every empty state has one large icon (Shortlist house, Compare bar chart); this one had none.
              Connection: .empty-panel styles; public/design/emoji/world_map_3d.png. */}
          <Emoji name="world_map" size={56} />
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
