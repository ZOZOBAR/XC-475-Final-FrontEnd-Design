import { safeHttpUrl, streetViewUrl } from "./data/safe";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Home, Preferences } from "./data/demo";
import {
  money,
  commuteLabel,
  buildingZillowUrl,
  listingQuality,
  listingSnapshot,
  demoAreas,
  roommates,
  downloadSummary,
  landlordQuestions,
} from "./data/demo";
import { areaProfile } from "./data/evidence";
import { publicContext, number } from "./data/landlordLab";
import { neighborhoodEvidence } from "./data/neighborhoodEvidence";
import { Button } from "./components/UI";
import { Heading, Bento, HomePhoto, Status } from "./components/CivueUI";
import { NeighborhoodMap } from "./components/NeighborhoodMap";
import { AreaPersonality } from "./components/AreaPersonality";
import { NeighborhoodPhoto } from "./components/CivueUI";
import { NeighborhoodEvidence } from "./components/NeighborhoodEvidence";
import { StatusLabel } from "./components/StatusLabel";
import { ListingEvidenceChips, ListingEvidenceSection } from "./components/ListingEvidence";
import { useBuildingStatus, useDestination, useStations, useVisitedAreas } from "./data/shared";
import { daysSince, kmLabel, nearestPlace } from "./components/mapGame";
import { pilotAreas } from "./data/pilotAreas";
import { areaId } from "./data/api";
import brand from "./data/brand.json" with { type: "json" };

/**
 * @summary The six main journey screens: Landing, Explore, Property, Compare, Decision, Shortlist.
 * Syntax: each screen is a function component taking the whole `DemoContext` as props; the
 *   `Screen` union type lists every valid hash route.
 * Logic: screens hold only local UI state (sliders, notes, open panels); shared state and actions
 *   come from App, and evidence comes from src/data adapters and the shared components.
 * Connection: src/App.tsx maps the URL hash to these exports; src/evidenceScreens.tsx reuses the
 *   `DemoContext` type for the lazy Landlords and Neighborhoods screens.
 */
/** Syntax: one contract passes state and actions from App to every screen.
 * Logic: IDs, preferences and saves have one owner, not a store per page.
 * Connection: a future validated API can replace the demo adapter separately. */
export type Screen =
  | "landing"
  | "explore"
  | "property"
  | "compare"
  | "decision"
  | "shortlist"
  | "landlords"
  | "neighborhoods";
export type DemoContext = {
  listingServiceMessage: string;
  examples: boolean;
  setExamples: (value: boolean) => void;
  home: Home;
  homes: Home[];
  visible: Home[];
  preferences: Preferences;
  saved: string[];
  compare: string[];
  optedIn: boolean;
  introduction: string;
  navigate: (screen: Screen) => void;
  select: (id: string) => void;
  toggleSave: (id: string) => void;
  /** Per-home save state while a save is pending ("saving") or after it failed ("error"). */
  saveStatus: Record<string, "saving" | "error">;
  /** Adds or removes a home from the compare selection without leaving the page. */
  toggleCompare: (id: string) => void;
  /** How many homes Compare shows side by side today (read from App, not hard-coded here). */
  compareSlots: number;
  addCompare: (id: string) => void;
  setCompare: (ids: string[]) => void;
  editPreferences: () => void;
  resetPreferences: () => void;
  setAreaFilter: (area: string) => void;
  updatePreferences: (patch: Partial<Preferences>) => void;
  setOptedIn: (value: boolean) => void;
  introduce: (name: string) => void;
  notify: (message: string) => void;
};

// Syntax: a shared card combines the same Home props with App actions.
// Logic: save is reversible; photos/prices stay explicitly illustrative.
// Connection: Home, Explore and Shortlist reuse this instead of copying facts.
function Listing({
  home,
  context,
  compact = false,
  onMapSelect,
}: {
  home: Home;
  context: DemoContext;
  compact?: boolean;
  onMapSelect?: () => void;
}) {
  const saved = context.saved.includes(home.id);
  const inCompare = context.compare.includes(home.id);
  const saveState = context.saveStatus[home.id] ?? (saved ? "saved" : "unsaved");
  /**
   * Syntax: three small hooks from src/data/shared.ts; `cardRef` lets the building lookup wait
   *   until this card scrolls into view.
   * Logic (brief 04 §C16): for real listing records only, show the nearest T stop and its
   *   straight-line km, km to the chosen destination, days since the record was observed and
   *   the building-record status the API returns. Sample homes have illustrative pins, so they
   *   get none of these. Distances are straight-line and say so.
   * Connection: stations come from the same /api/map payload the map uses; the destination is
   *   the one picked on the map; the status comes from /api/listings/:id.
   */
  const stations = useStations();
  const [destination] = useDestination();
  const [cardRef, building] = useBuildingStatus(home);
  const point: [number, number] | null = home.listing
    ? [home.listing.longitude, home.listing.latitude]
    : null;
  const stop = point && stations ? nearestPlace(point, stations) : null;
  const observedDays = home.listing ? daysSince(home.listing.observedAt) : null;
  return (
    <article
      ref={cardRef}
      data-home-id={home.id}
      className={
        "listing-card " +
        (compact ? "compact" : "") +
        (context.home.id === home.id ? " is-selected" : "")
      }
    >
      <button
        className="listing-photo-button"
        aria-label={"Open " + home.title}
        onClick={() => {
          context.select(home.id);
          context.navigate("property");
        }}
      >
        <HomePhoto home={home} />
      </button>
      <div className="listing-body">
        {/*
          Syntax: a small tag rendered only for fictional homes (`!home.listing`).
          Logic: Explore V1.1 marks every sample card EXAMPLE so illustrative homes are never
            mistaken for listing records; MAPC rows already show their dated MAPC line.
          Connection: the Status pill on the results heading says "sample"/"snapshot" overall.
        */}
        {!home.listing && <span className="example-tag">EXAMPLE</span>}
        <button
          className="listing-title"
          onClick={() => {
            context.select(home.id);
            context.navigate("property");
          }}
        >
          {home.title}
        </button>
        <strong>
          {money(home.rent)} <small>/ mo</small>
        </strong>
        <p>
          {home.beds} bed · {home.area}
        </p>
        {/* Syntax: rendered unless the home has evidence. Logic: MAPC cards with evidence carry
            routed walk and bike times on the listing page, so the old "Commute unknown" line is
            dropped there; sample homes keep their illustrative minutes.
            Connection: commuteLabel() in src/data/demo.ts; evidence.commute. */}
        {!home.evidence && <p className="muted small">{commuteLabel(home)}</p>}
        {home.listing && (
          <p className="listing-source-date">
            MAPC · observed {home.listing.observedAt} · availability unknown
          </p>
        )}
        {/*
          Syntax: renders only when `home.evidence` exists (MAPC listings with a built evidence row).
          Logic: price chip, area price rank, daily life and maintenance scores, and any flags, each
            with its state; no overall score. Sample EXAMPLE homes have no evidence, so nothing shows.
          Connection: src/components/ListingEvidence.tsx; evidence attached in src/data/demo.ts.
        */}
        {home.evidence && <ListingEvidenceChips evidence={home.evidence} area={home.area} />}
        {point && !compact && (
          <ul className="listing-facts" aria-label="Location and record facts">
            <li>
              Nearest T:{" "}
              {stop
                ? stop.place.name + " · " + kmLabel(point, [stop.place.longitude, stop.place.latitude])
                : stations
                  ? "none found"
                  : "loading…"}
            </li>
            <li>
              {destination.name}: {kmLabel(point, [destination.longitude, destination.latitude])} straight line
            </li>
            <li>
              {observedDays === null ? "Observation date unknown" : "Observed " + observedDays + " days ago"}
            </li>
            {/* Syntax: one of three lines, chosen by the listing's evidence. Logic: with evidence,
                say which building the ad was matched to (its City-record address) or that it could
                not be identified; this replaces the old street-address check, which read "Not
                verified" on every MAPC card because MAPC gives no street address. Homes without
                evidence keep the API status. Connection: parcel.match / nearestParcel.address from
                scripts/refresh-listing-evidence.mjs; useBuildingStatus() for the fallback. */}
            <li>
              {home.evidence
                ? home.evidence.parcel.match === "verified" && home.evidence.nearestParcel.address?.value
                  ? "Building: " + home.evidence.nearestParcel.address.value + " (matched to City records)"
                  : "Building: not identified"
                : <>Building record: {building ? <StatusLabel status={building.status} /> : "checking…"}</>}
            </li>
          </ul>
        )}
        {!compact && (
          <div className="listing-actions">
            {/* Syntax: `&&` renders the link only when a URL exists. Logic: listings without a
                public ad link (broker/MLS rows) show no source link instead of a dead one.
                Connection: listing.url from scripts/import-listings.mjs. */}
            {home.listing?.url && (
              <a
                className="link-button"
                href={safeHttpUrl(home.listing.url)}
                target="_blank"
                rel="noopener noreferrer"
                title="Recorded source link; may have expired"
              >
                Source post ↗
              </a>
            )}
            {/*
              Syntax: a plain anchor; `rel="noopener noreferrer"` stops the new tab reaching this
                window or learning where it came from; `streetViewUrl()` (src/data/safe.ts) returns
                the link only when both coordinates are real numbers.
              Logic: "See the street" opens Google Street View at the listing's source point in a
                new tab. No API key, nothing embedded. Only real listing coordinates qualify; sample
                homes have illustrative pins, so they get no link.
              Connection: brief 02 §6b; swap the href for a Mapillary viewer link if the team
                prefers an open source later.
            */}
            {/* Syntax: rendered only when a Zillow address link can be built. Logic: every shown
                listing has a confirmed building, so every card links to Zillow's rental search
                for that exact address. Connection: buildingZillowUrl() in src/data/demo.ts. */}
            {buildingZillowUrl(home.evidence) && (
              <a
                className="link-button"
                href={safeHttpUrl(buildingZillowUrl(home.evidence))}
                target="_blank"
                rel="noopener noreferrer"
                title="Opens Zillow's rental search for this building's address"
              >
                This building on Zillow ↗
              </a>
            )}
            {home.listing && (
              <a
                className="link-button"
                href={streetViewUrl(home.listing.latitude, home.listing.longitude)}
                target="_blank"
                rel="noopener noreferrer"
                title="Opens Google Maps Street View at the approximate source point"
              >
                See the street ↗ <small>Opens Google Maps</small>
              </a>
            )}
            {onMapSelect && (
              <button className="show-on-map" onClick={onMapSelect}>
                ◎ Show on map
              </button>
            )}
            <button
              className="link-button"
              onClick={() => {
                context.select(home.id);
                context.navigate("property");
              }}
            >
              View details →
            </button>
            {/*
              Syntax: a toggle button; `aria-pressed` states the persistent selection in words as
                well ("✓ Selected for compare"), so it is not colour-only.
              Logic (Handoff V2 §3, compare contract): selecting does not navigate. It stays
                selected until clicked again; the count and the "Compare selected" button elsewhere
                on the page are derived from the same `context.compare` list.
              Connection: App.tsx `toggleCompare`; CompareProgress below shows the count.
            */}
            <button
              className="compare-toggle nestq-interactive"
              aria-label={(inCompare ? "Remove " : "Add ") + home.title + (inCompare ? " from compare" : " to compare")}
              aria-pressed={inCompare}
              onClick={() => context.toggleCompare(home.id)}
            >
              {inCompare ? "✓ Selected for compare" : "＋ Compare"}
            </button>
            {/*
              Syntax: `data-save-state` exposes unsaved / saving / saved / error for tests and CSS;
                `aria-busy` marks the pending moment.
              Logic (save contract): text and icon carry the state; saved is brand brown, never
                coral; a failed write rolls back and the same button becomes "Retry".
              Connection: App.tsx `toggleSave` and `saveStatus`.
            */}
            <button
              className="save-button nestq-interactive"
              aria-label={(saved ? "Remove " : "Save ") + home.title}
              aria-pressed={saved}
              aria-busy={saveState === "saving"}
              data-save-state={saveState}
              onClick={() => context.toggleSave(home.id)}
            >
              {saveState === "saving"
                ? "Saving…"
                : saveState === "error"
                  ? "⚠ Couldn't save · Retry"
                  : saved
                    ? "♥ Saved"
                    : "♡ Save"}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * @summary Compare count and the "Compare selected" action (Handoff V2 §3, compare progress).
 * Syntax: everything is derived from `context.compare` and `context.compareSlots`; the count sits
 *   in a `role="status"` live region so a change is announced.
 * Logic: shows how many homes are selected and what is needed next. The button is enabled only
 *   when the selection fills the Compare screen's slots, and the reason is written out when it
 *   is not, so a disabled button is never unexplained. The slot count is today's behaviour, not
 *   an approved min/max (see COMPARE_SLOTS in App.tsx).
 * Connection: used on Explore and Shortlist; the toggle buttons on Listing cards feed it.
 */
function CompareProgress({ context }: { context: DemoContext }) {
  const count = context.compare.filter((id) => context.homes.some((h) => h.id === id)).length;
  const ready = count === context.compareSlots;
  return (
    <div className="compare-progress">
      <p role="status">
        {count} selected for compare{ready ? " · ready" : " · select " + (context.compareSlots - count) + " more"}
      </p>
      <Button kind="outline" disabled={!ready} onClick={() => context.navigate("compare")}>
        Compare selected →
      </Button>
    </div>
  );
}

/** Syntax: controlled inputs update App's validated preference shape.
 * Logic: Figma's starting card is a usable filter form, not an image.
 * Connection: the primary CTA uses exactly those values on Explore. */
export function Landing(context: DemoContext) {
  const { preferences, updatePreferences, navigate, homes } = context;
  return (
    <main className="civue-page home-page" data-node-id="202:160">
      <Heading
        title={brand.tagline}
        subtitle="Find clarity before choosing your next Boston home."
      />
      <div className="home-top">
        <Bento
          className="sand search-bento"
          title="Start with what matters to you"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate("explore");
            }}
          >
            <div className="home-fields">
              <label>
                <span className="field-caption">Location</span>
                <select
                  aria-label="Location"
                  value={preferences.area}
                  onChange={(e) => updatePreferences({ area: e.target.value })}
                >
                  {demoAreas.map((area) => (
                    <option key={area} value={area}>
                      {area === "All areas" ? "Location · Boston" : area}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="field-caption">Monthly budget</span>
                <input
                  aria-label="Monthly budget"
                  type="number"
                  min="1"
                  max="20000"
                  required
                  value={preferences.budget}
                  onChange={(e) =>
                    updatePreferences({ budget: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                <span className="field-caption">Move-in date</span>
                <input
                  aria-label="Move-in date"
                  type="date"
                  value={preferences.moveIn}
                  onChange={(e) =>
                    updatePreferences({ moveIn: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="status-row">
              <Status>
                {preferences.area === "All areas" ? "Boston" : preferences.area}
              </Status>
              <Status>≤ {money(preferences.budget)} / mo</Status>
            </div>
            <Button type="submit">Explore homes →</Button>
            <Button
              type="button"
              kind="outline"
              onClick={() => navigate("neighborhoods")}
            >
              Understand neighborhoods first →
            </Button>
            <button
              type="button"
              className="link-button start-sentence"
              onClick={context.editPreferences}
            >
              Or start with a sentence
            </button>
          </form>
        </Bento>
        <Bento className="boston-visual">
          <NeighborhoodPhoto
            area={
              preferences.area === "All areas" ? "Allston" : preferences.area
            }
          />
          <div className="glass neighborhood-caption">
            <span className="mono">Boston / neighborhood context</span>
            <strong>Find a place. Understand the context.</strong>
          </div>
        </Bento>
      </div>
      <div className="home-bottom">
        <Bento title="Homes worth exploring" className="featured-bento">
          <Status>
            3 {context.examples ? "sample homes" : "dated listing records"}
          </Status>
          <div className="featured-homes">
            {homes.slice(0, 3).map((home) => (
              <Listing key={home.id} home={home} context={context} compact />
            ))}
          </div>
        </Bento>
        <Bento className="sand factor-bento" title="Compare what counts">
          {["Rent", "Commute", "Neighborhood", "Evidence"].map((label) => (
            <button
              key={label}
              onClick={() =>
                navigate(
                  label === "Neighborhood"
                    ? "neighborhoods"
                    : label === "Evidence"
                      ? "landlords"
                      : "compare",
                )
              }
            >
              {label}
              <span>↗</span>
            </button>
          ))}
        </Bento>
        <Bento className="steps-bento">
          {["Set priorities", "Explore options", "Evaluate clearly"].map(
            (step, i) => (
              <button
                key={step}
                onClick={() =>
                  i === 0
                    ? context.editPreferences()
                    : navigate(i === 1 ? "explore" : "compare")
                }
              >
                <span className="mono">0{i + 1}</span>
                <strong>{step}</strong>
              </button>
            ),
          )}
        </Bento>
      </div>
      <section className="home-source-strip">
        <div>
          <span className="mono">Why student context matters</span>
          <strong>
            {number(publicContext.student.totalCity)} Boston students
          </strong>
          <p>
            Off-campus, not at home · 2023 report. Historical context, not
            today's population.
          </p>
          <a
            href={safeHttpUrl(publicContext.student.source)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Read source ↗
          </a>
        </div>
        <NeighborhoodEvidence area="Allston" compact />
      </section>
    </main>
  );
}

/** Syntax: CSS variables make one grid resizable; pointer/keyboard share a setter.
 * Logic: results and map use the same filters; empty results offer recovery.
 * Connection: a result commits its ID before navigating to Property. */
/**
 * @summary Homes offered in a Compare picker: compared and saved homes, then the first matches.
 * Syntax: a Set of wanted ids; `filter` keeps snapshot order.
 * Logic: keeps the two selects short now that `context.homes` holds every listing.
 * Connection: Compare screen selects; App.tsx context.
 */
function compareChoices(context: DemoContext): Home[] {
  const ids = new Set([...context.compare, ...context.saved, ...context.visible.slice(0, 60).map((h) => h.id)]);
  return context.homes.filter((h) => ids.has(h.id));
}
/** Syntax: a module constant. Logic: cards and pins drawn per "page" of Explore results.
 * Connection: Explore below. */
const EXPLORE_PAGE = 40;
export function Explore(context: DemoContext) {
  const [mapPercent, setMapPercent] = useState(60);
  const layout = useRef<HTMLDivElement>(null);
  const { visible, home, preferences, updatePreferences, navigate } = context;
  /**
   * Syntax: `shownFor` remembers which filter set the "show more" count belongs to; comparing it
   *   with the current filters during render resets the count without an effect.
   * Logic: `visible` is every listing that passes the filters (up to 2,492). Drawing them all at
   *   once stalls the page and the map, so the list and the map pins show the first
   *   EXPLORE_PAGE and a button adds the next page. The heading always gives the full count.
   *   The selected home is kept in the shown set so its pin and card never disappear.
   * Connection: App.tsx `visible`; the results list, NeighborhoodMap `homes` and the button below.
   */
  const filterKey = [preferences.area, preferences.budget, preferences.beds, preferences.commute, context.examples].join("|");
  const [shownFor, setShownFor] = useState({ key: filterKey, count: EXPLORE_PAGE });
  const shownCount = shownFor.key === filterKey ? shownFor.count : EXPLORE_PAGE;
  const shown = useMemo(() => {
    const page = visible.slice(0, shownCount);
    return page.some((h) => h.id === home.id) || !visible.some((h) => h.id === home.id)
      ? page
      : [home, ...page];
  }, [visible, shownCount, home]);
  const changeWidth = (value: number) =>
    setMapPercent(Math.max(30, Math.min(70, value)));
  /**
   * Syntax: `useVisitedAreas(current, allowed)` returns the pilot ids opened in this browser and
   *   marks the current one; everything else is derived from existing App state.
   * Logic (brief 04 §C17): "Explored 3 of 4 neighborhoods · 6 saved · 2 compared". Visiting is
   *   recorded when a pilot area is the active Explore filter. No account, no server state.
   * Connection: localStorage["nestq-visited-areas"]; `saved` and `compare` come from App.tsx.
   */
  const pilotIds = pilotAreas.map((a) => a.id);
  const visited = useVisitedAreas(
    preferences.area === "All areas" ? null : areaId(preferences.area),
    pilotIds,
  );
  return (
    <main className="civue-page explore-page" data-node-id="202:205">
      <Heading
        title="Explore Boston rentals"
        subtitle="Find your area, compare a home, and know what to ask."
      />
      <p className="status-row explore-progress" aria-label="Exploration progress">
        <Status>
          Explored {visited.length} of {pilotIds.length} neighborhoods ·{" "}
          {context.saved.length} saved · {context.compare.length} compared
        </Status>
        <span className="small muted">Kept in this browser only.</span>
      </p>
      {preferences.area !== "All areas" && (
        <AreaPersonality area={preferences.area} compact />
      )}
      <section className="listing-dataset-banner" aria-label="Home data source">
        <div>
          <span className="mono">
            {context.examples
              ? "ILLUSTRATIVE EXAMPLES"
              : "REAL LISTING SNAPSHOTS / SEPTEMBER 2026"}
          </span>
          <p>
            {context.examples
              ? "Five fictional homes for trying the flow."
              : listingQuality.counts.shown.toLocaleString("en-US") +
                " rental ads seen online in September 2026 (MAPC), each matched to a City of Boston building record and linked to that building on Zillow. This is a dated sample, not every rental in Boston: " +
                (listingQuality.counts.total - listingQuality.counts.shown).toLocaleString("en-US") +
                " other ads are left out because the building could not be confirmed, the rent looked wrong, or it repeated another ad. Whether a home is still available is unknown. Commute goals are not used to filter these ads."}
            {!context.examples && context.listingServiceMessage}
          </p>
        </div>
        <label>
          Home data
          <select
            aria-label="Home data"
            value={context.examples ? "sample" : "listings"}
            onChange={(e) => context.setExamples(e.target.value === "sample")}
          >
            <option value="listings">MAPC · September 2026</option>
            <option value="sample">Illustrative demo homes</option>
          </select>
        </label>
        {!context.examples && (
          <a href={safeHttpUrl(listingSnapshot.sourceUrl)} target="_blank" rel="noopener noreferrer">
            MAPC source ↗
          </a>
        )}
      </section>
      <section className="search-filters" aria-label="Housing filters">
        <label>
          <span className="sr-only">Neighborhood</span>
          <select
            aria-label="Neighborhood"
            value={preferences.area}
            onChange={(e) => updatePreferences({ area: e.target.value })}
          >
            {demoAreas.map((area) => (
              <option key={area} value={area}>
                {area === "All areas" ? "Neighborhood" : area}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Price range</span>
          <select
            aria-label="Price range"
            value={preferences.budget}
            onChange={(e) =>
              updatePreferences({ budget: Number(e.target.value) })
            }
          >
            {[...new Set([2000, 2500, 3000, 3500, preferences.budget])]
              .sort((a, b) => a - b)
              .map((v) => (
                <option value={v} key={v}>
                  Up to {money(v)}
                </option>
              ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Bedrooms</span>
          <select
            aria-label="Bedrooms"
            value={preferences.beds}
            onChange={(e) =>
              updatePreferences({ beds: Number(e.target.value) })
            }
          >
            <option value={0}>Bedrooms · any</option>
            <option value={1}>1+ bedroom</option>
            <option value={2}>2+ bedrooms</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Commute</span>
          <select
            aria-label="Commute"
            value={preferences.commute}
            onChange={(e) =>
              updatePreferences({ commute: Number(e.target.value) })
            }
          >
            {[...new Set([15, 25, 35, 60, preferences.commute])]
              .sort((a, b) => a - b)
              .map((v) => (
                <option key={v} value={v}>
                  {context.examples ? "Within " : "Goal: "}
                  {v} min
                </option>
              ))}
          </select>
        </label>
        <Button kind="outline" onClick={context.editPreferences}>
          More filters
        </Button>
      </section>
      {!visible.length && (
        <NeighborhoodMap
          area={preferences.area}
          onAreaChange={context.setAreaFilter}
        />
      )}
      {visible.length ? (
        <div
          ref={layout}
          className="explore-layout"
          style={{ "--map-width": mapPercent + "%" } as CSSProperties}
        >
          <NeighborhoodMap
            area={preferences.area}
            onAreaChange={context.setAreaFilter}
            homes={shown}
            selectedHomeId={home.id}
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
          <div
            className="resize-handle"
            role="separator"
            aria-label="Resize map and evidence panels"
            aria-orientation="vertical"
            aria-valuemin={30}
            aria-valuemax={70}
            aria-valuenow={mapPercent}
            tabIndex={0}
            onKeyDown={(e) => {
              if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                e.preventDefault();
                changeWidth(mapPercent + (e.key === "ArrowRight" ? 5 : -5));
              }
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              e.preventDefault();
            }}
            onPointerMove={(e) => {
              const rect = layout.current?.getBoundingClientRect();
              if (e.buttons === 1 && rect)
                changeWidth(
                  Math.round(((e.clientX - rect.left) / rect.width) * 100),
                );
            }}
          >
            <span>⋮</span>
          </div>
          <Bento className="results-bento">
            <div className="results-heading">
              {/* Syntax: one heading, two wordings. Logic: MAPC rows are dated ads, so the heading
                  says so; sample homes keep "homes match". Connection: `visible` from App.tsx. */}
              <h2>
                {context.examples
                  ? visible.length + " homes match"
                  : visible.length.toLocaleString("en-US") + " ads from September 2026 match"}
              </h2>
              <Status>
                {shown.length < visible.length
                  ? "showing " + shown.length + " of " + visible.length.toLocaleString("en-US")
                  : context.examples ? visible.length + " sample matches" : "all shown"}
              </Status>
            </div>
            <CompareProgress context={context} />
            <div className="result-list">
              {shown.map((item) => (
                <Listing
                  key={item.id}
                  home={item}
                  context={context}
                  onMapSelect={() => {
                    context.select(item.id);
                    document
                      .querySelector(".geography-panel")
                      ?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                />
              ))}
              {/* Syntax: rendered only while more matches remain. Logic: adds the next page of
                  cards and pins (newest first), so every matching listing can be reached.
                  Connection: `shownFor` above. */}
              {shown.length < visible.length && (
                <Button
                  kind="outline"
                  onClick={() => setShownFor({ key: filterKey, count: shownCount + EXPLORE_PAGE })}
                >
                  Show {Math.min(EXPLORE_PAGE, visible.length - shown.length)} more homes
                </Button>
              )}
            </div>
          </Bento>
        </div>
      ) : (
        <Bento className="empty-state">
          <h2>Let's widen the map.</h2>
          <p>
            {context.examples
              ? "Your filters rule out our five sample homes. Try another area, budget or commute."
              : "None of the " + listingQuality.counts.shown.toLocaleString("en-US") + " September 2026 ads shown here fit these filters. This is a dated sample, not proof that no homes are available."}
          </p>
          <div className="action-row">
            <Button onClick={context.editPreferences}>
              Edit one requirement →
            </Button>
            <Button kind="outline" onClick={context.resetPreferences}>
              Reset demo filters
            </Button>
          </div>
        </Bento>
      )}
      <div className="layout-controls">
        <label>
          Map space
          <input
            aria-label="Map space percentage"
            type="range"
            min="30"
            max="70"
            value={mapPercent}
            onChange={(e) => changeWidth(Number(e.target.value))}
          />
          <output>{mapPercent}%</output>
        </label>
        <button
          className="link-button"
          onClick={() => changeWidth(mapPercent > 50 ? 35 : 65)}
        >
          {mapPercent > 50 ? "Focus on results" : "Expand map"}
        </button>
        <span className="small muted">
          {context.examples
            ? "Five illustrative homes · no live availability"
            : "MAPC September 2026 pilot · current availability unknown"}
          {preferences.moveIn
            ? " · target date " + preferences.moveIn + " (planning only)"
            : ""}
        </span>
      </div>
      <NeighborhoodEvidence
        key={home.area}
        area={preferences.area === "All areas" ? home.area : preferences.area}
      />
      <div className="action-row support-links">
        <Button kind="text" onClick={() => navigate("neighborhoods")}>
          Find your neighborhood feel ↗
        </Button>
        <Button kind="text" onClick={() => navigate("landlords")}>
          Open the full evidence lab ↗
        </Button>
      </div>
    </main>
  );
}

function EducationalReview({ home }: { home: Home }) {
  if (home.listing)
    return (
      <section className="educational-review">
        <div>
          <span className="mono">
            DATED LISTING RECORD / VERIFY BEFORE CONTACTING
          </span>
          <h2>What still needs a real answer?</h2>
          <p>
            This MAPC record was observed {home.listing.observedAt}, with a
            source post dated {home.listing.postedAt}. Its rent is an
            asking-price snapshot. Availability, unit address, condition,
            utilities and bathroom count remain unverified. Building records
            are shown below only where the listing could be matched to a
            parcel.
          </p>
          {/* Syntax/Logic: same rule as the card: no recorded URL, no link. Connection: Home.listing.url. */}
          {home.listing.url && (
            <a href={safeHttpUrl(home.listing.url)} target="_blank" rel="noopener noreferrer">
              Recorded listing link ↗ (may have expired)
            </a>
          )}
          <p className="small">
            AI review preview remains paused; these questions are source-aware
            guidance, not a model assessment.
          </p>
        </div>
      </section>
    );
  return (
    <section className="educational-review">
      <div>
        <span className="mono">A detail you may not have asked about</span>
        <h2>Picture living here.</h2>
        <p className="small muted">
          Illustrative scenario · not a live AI assessment
        </p>
      </div>
      <div className="review-cards">
        <article>
          <span className="mono">01 / The example</span>
          <h3>
            {home.heating ? "A heating complaint." : "A gap in the record."}
          </h3>
          <p>
            {home.heating
              ? "A fictional January record mentions unreliable heating. We do not know whether it was repaired."
              : "There is no repair history for this sample home. Missing information does not establish a problem."}
          </p>
        </article>
        <article>
          <span className="mono">02 / What it could mean</span>
          <h3>
            {home.heating
              ? "A cold evening after class."
              : "Your first week at home."}
          </h3>
          <p>
            {home.heating
              ? "Imagine coming home from a late class in January. The kettle is on, but your coat stays on too. If a heating issue were still unresolved, evenings could feel like this. The record does not tell us whether it was fixed."
              : "Imagine your first week here and a repair comes up. You want to know who answers and what happens next. A blank record cannot answer that."}
          </p>
        </article>
        <article>
          <span className="mono">03 / What to ask</span>
          <h3>Turn an unknown into a question.</h3>
          <p>
            {home.heating
              ? "“What was repaired, when, and can I see the repair history?”"
              : "“Who handles maintenance, and how do I report a repair?”"}
          </p>
        </article>
      </div>
    </section>
  );
}

/** Syntax: reusable cards compose the Figma two-row property grid.
 * Logic: sample property facts and real neighborhood context have separate labels.
 * Connection: save/compare use App state; the same flat evidence card travels on. */
export function Property(context: DemoContext) {
  const { home, preferences, navigate } = context;
  return (
    <main className="civue-page property-page" data-node-id="202:254">
      <Heading
        title="Property overview"
        subtitle={
          <button className="link-button" onClick={() => navigate("explore")}>
            Back to explore / {home.area}, Boston area
          </button>
        }
      />
      <div className="property-top">
        <HomePhoto home={home} caption />
        <Bento className="property-summary">
          <h2>{home.beds}-bedroom apartment</h2>
          <strong className="property-price">
            {money(home.rent)} <small>/ month</small>
          </strong>
          <div className="property-meta">
            <p>
              {home.title} · {home.area}
            </p>
            <p>
              {home.beds} beds · {home.baths ?? "unknown"} bath ·{" "}
              {home.listing ? "September 2026 listing snapshot" : "sample home"}
            </p>
            <p>
              {home.rent <= preferences.budget ? "Within" : "Above"} your{" "}
              {money(preferences.budget)} budget
            </p>
          </div>
          <div className="status-row">
            <Status tone="unknown">Property match unknown</Status>
            <Status tone="verify">Condition to verify</Status>
          </div>
          <div className="action-row">
            <Button
              onClick={() => context.toggleSave(home.id)}
              aria-pressed={context.saved.includes(home.id)}
            >
              {context.saved.includes(home.id) ? "Saved ✓" : "Save home"}
            </Button>
            <Button kind="outline" onClick={() => context.addCompare(home.id)}>
              Compare
            </Button>
          </div>
        </Bento>
      </div>
      <div className="property-bottom">
        <Bento title="At a glance">
          <dl className="facts-list">
            <div>
              <dt>Home</dt>
              <dd>
                {home.beds} beds · {home.baths ?? "unknown"} bath
              </dd>
            </div>
            <div>
              <dt>Location & transit</dt>
              <dd>
                {home.area} · {home.transit}
              </dd>
            </div>
            <div>
              <dt>Lease information</dt>
              <dd>Terms and availability unverified</dd>
            </div>
          </dl>
        </Bento>
        <Bento title="What to know before renting">
          <dl className="facts-list">
            <div>
              <dt>Cost breakdown</dt>
              <dd>{money(home.rent)} rent · fees and utilities unknown</dd>
            </div>
            <div>
              <dt>Commute estimate</dt>
              <dd>{commuteLabel(home)}</dd>
            </div>
            <div>
              <dt>Evidence / verification status</dt>
              <dd>
                Area sources available separately. This home's repairs and
                management are unknown.
              </dd>
            </div>
          </dl>
        </Bento>
        <NeighborhoodMap
          area={home.area}
          homes={[home]}
          selectedHomeId={home.id}
          onHomeSelect={context.select}
        />
      </div>
      {/*
        Syntax: ListingEvidenceSection returns null when the home has no evidence.
        Logic: full per-listing evidence for MAPC listings, including "Nearby building records
          (approximate match, N m)"; sample homes are unaffected.
        Connection: src/components/ListingEvidence.tsx; /api/listings/:id carries the same fields.
      */}
      <ListingEvidenceSection home={home} />
      <NeighborhoodEvidence key={home.area} area={home.area} />
      <EducationalReview home={home} />
      <div className="action-row section-actions">
        <Button onClick={() => navigate("decision")}>
          Review decision checklist →
        </Button>
        <Button kind="text" onClick={() => navigate("landlords")}>
          Inspect source records ↗
        </Button>
      </div>
    </main>
  );
}

/** Syntax: selectors resolve two distinct IDs; shared adapters supply evidence.
 * Logic: compare trade-offs, never assign a winning landlord or safety score.
 * Connection: the selected home continues into the same decision checklist. */
export function Compare(context: DemoContext) {
  const chosen = context.compare
    .map((id) => context.homes.find((h) => h.id === id))
    .filter((h): h is Home => !!h);
  const [a, b] = chosen;
  if (!a || !b)
    return (
      <main className="civue-page">
        <Heading
          title="Choose two homes."
          subtitle="Compare their trade-offs and open questions."
        />
        <Button onClick={() => context.navigate("explore")}>
          Choose homes →
        </Button>
      </main>
    );
  /**
   * Syntax: a fact is a label plus either a string or a React node, so a missing field can render
   *   the shared StatusLabel instead of prose.
   * Logic: Compare V1.1 shows missing fields explicitly: commute is "Not verified" for listing
   *   records (no route was calculated), bathrooms "Not verified" when the source has none, and
   *   area evidence "Data unavailable" when the extract does not cover the area.
   * Connection: StatusLabel phrases match the API's DataStatus enum.
   */
  const facts = (home: Home): [string, ReactNode][] => [
    ["Monthly cost", money(home.rent) + " / mo"],
    [
      "Commute",
      home.commute === null ? (
        <>
          <StatusLabel status="not_verified" /> {commuteLabel(home)}
        </>
      ) : (
        commuteLabel(home)
      ),
    ],
    [
      "Bathrooms",
      home.baths === null ? <StatusLabel status="not_verified" /> : home.baths + " bath",
    ],
    ["Neighborhood", home.area],
    [
      "Evidence status",
      neighborhoodEvidence(home.area) ? (
        "Area records only"
      ) : (
        <>
          <StatusLabel status="data_unavailable" /> Area extract
        </>
      ),
    ],
  ];
  return (
    <main className="civue-page compare-page" data-node-id="202:292">
      <Heading
        title="Compare homes, not just prices."
        subtitle="See trade-offs and missing information side by side."
      />
      <Bento className="sand comparison-selector">
        <div className="compare-selectors">
          {[a, b].map((home, i) => (
            <label key={i}>
              <span className="sr-only">Home {i ? "B" : "A"}</span>
              <select
                aria-label={"Home " + (i ? "B" : "A")}
                value={home.id}
                onChange={(e) =>
                  context.setCompare(
                    context.compare.map((id, index) =>
                      index === i ? e.target.value : id,
                    ),
                  )
                }
              >
                {/* Syntax: a Set of ids, then filter. Logic: with every listing loaded, the picker
                    offers this home, saved homes and the first 60 current matches, not 2,492
                    options. Connection: App.tsx `visible`, `saved`, `compare`. */}
                {compareChoices(context)
                  .filter(
                    (h) => h.id === home.id || !context.compare.includes(h.id),
                  )
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      Home {i ? "B" : "A"} / {h.area} · {h.title}
                    </option>
                  ))}
              </select>
            </label>
          ))}
          <Button kind="outline" onClick={() => context.navigate("explore")}>
            + Add a home
          </Button>
        </div>
        <Status>
          A / B selected ·{" "}
          {context.examples ? "sample homes" : "listing snapshots"}
        </Status>
      </Bento>
      <div className="comparison-grid">
        {[a, b].map((home, i) => (
          <Bento
            key={i}
            className={
              "comparison-column theme-" + areaProfile(home.area).theme
            }
          >
            <HomePhoto home={home} />
            <h2>
              {home.area} {home.beds === 1 ? "apartment" : "home"}
            </h2>
            <strong className="compare-price">
              {money(home.rent)} <small>/ mo</small>
            </strong>
            <dl className="comparison-facts">
              {facts(home).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <button
              className="link-button"
              onClick={() => {
                context.select(home.id);
                context.navigate("decision");
              }}
            >
              Review home {i ? "B" : "A"} →
            </button>
          </Bento>
        ))}
        <Bento className="priorities-column">
          <HomePhoto home={a} />
          <h2>Your priorities</h2>
          <strong className="compare-price">What matters most</strong>
          <dl className="comparison-facts">
            {[
              ["Monthly cost", "Up to " + money(context.preferences.budget)],
              ["Commute", "Within " + context.preferences.commute + " min"],
              ["Bathrooms", "Any"],
              ["Neighborhood", context.preferences.area],
              ["Evidence status", "Unknown ≠ negative"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <Button kind="text" onClick={context.editPreferences}>
            Refine priorities ↗
          </Button>
        </Bento>
      </div>
      <div className="tradeoff-strip">
        <span className="mono">The trade-off</span>
        <p>
          {money(Math.abs(a.rent - b.rent))}/month ·{" "}
          {a.commute !== null && b.commute !== null
            ? Math.abs(a.commute - b.commute) + " minutes difference."
            : "Commute difference unknown."}{" "}
          No forced winner.
        </p>
      </div>
      <div className="comparison-context">
        {[a, b].map((home, i) => (
          <NeighborhoodEvidence
            key={i + "-" + home.id}
            area={home.area}
            compact
          />
        ))}
      </div>
      <div className="action-row section-actions">
        <Button
          onClick={() => {
            context.select(a.id);
            context.navigate("decision");
          }}
        >
          Review decision →
        </Button>
        <Button kind="outline" onClick={() => context.navigate("explore")}>
          Return to explore
        </Button>
      </div>
    </main>
  );
}

/** Syntax: per-home session state stores notes and four user checks.
 * Logic: progress counts the user's review steps, not verified property safety.
 * Connection: export includes source scope; no signup, payment or booking. */
export function Decision(context: DemoContext) {
  return <DecisionForHome key={context.home.id} context={context} />;
}
function DecisionForHome({ context }: { context: DemoContext }) {
  const { home, navigate, notify } = context;
  const [checked, setChecked] = useState<boolean[]>([
    false,
    false,
    false,
    false,
  ]);
  const [notes, setNotes] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [showQuestions, setShowQuestions] = useState(false);
  const [verification, setVerification] = useState(false);
  const done = checked.filter(Boolean).length;
  const questions = [
    "Total move-in costs",
    "Commute and transit details",
    "Lease terms and restrictions",
    "Listing source and last update",
  ];
  return (
    <main className="civue-page decision-page" data-node-id="202:343">
      <Heading
        title="Make the next move with confidence."
        subtitle="Review what you know, what is uncertain, and what to verify."
      />
      <div className="decision-top">
        <Bento className="selected-property">
          <HomePhoto home={home} />
          <div>
            <h2>Selected home</h2>
            <strong>{money(home.rent)} / month</strong>
            <p>
              {home.title} · {home.area}
            </p>
            <p className="small muted">
              {home.beds} beds · {commuteLabel(home)}
            </p>
            <button
              className="link-button"
              onClick={() => navigate("property")}
            >
              Review property ↗
            </button>
          </div>
        </Bento>
        <Bento className="sand readiness" title="Decision readiness">
          <p>Known facts / Open questions</p>
          <div
            className="readiness-segments"
            role="img"
            aria-label={done + " of 4 review steps marked complete"}
          >
            {checked.map((value, i) => (
              <span key={i} className={value ? "complete" : ""} />
            ))}
          </div>
          <p className="small muted">
            {done} of 4 review steps marked. This is your checklist, not a
            property rating.
          </p>
        </Bento>
      </div>
      <div className="decision-bottom">
        <Bento className="decision-checklist" title="What should you verify?">
          {questions.map((label, i) => (
            <label key={label}>
              <input
                type="checkbox"
                checked={checked[i]}
                onChange={(e) =>
                  setChecked((old) =>
                    old.map((value, index) =>
                      index === i ? e.target.checked : value,
                    ),
                  )
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </Bento>
        <Bento className="next-steps" title="Your next steps">
          <Status tone="unknown">Review state · this session</Status>
          <button
            className="step-control"
            onClick={() => setShowNotes((v) => !v)}
          >
            Save notes <span>↗</span>
          </button>
          {showNotes && (
            <label className="notes-field">
              Your notes
              <textarea
                aria-label="Decision notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
              <small>Session only. Download to keep a copy.</small>
            </label>
          )}
          <button className="step-control" onClick={() => navigate("property")}>
            Review evidence <span>↗</span>
          </button>
          <button
            className="step-control"
            onClick={() => setShowQuestions((v) => !v)}
          >
            Prepare questions <span>↗</span>
          </button>
          {showQuestions && (
            <ul className="prepared-questions">
              {landlordQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          )}
          <Button onClick={() => setVerification(true)}>
            Continue to verification →
          </Button>
          {verification && (
            <div className="verification-next" role="status">
              <strong>Bring these questions to your tour.</strong>
              <p>
                Ask for the lease, full costs, repair history and source dates.
                The demo cannot verify them for you.
              </p>
              <a
                href="https://www.boston.gov/departments/inspectional-services/inspecting-housing-boston"
                target="_blank"
                rel="noopener noreferrer"
              >
                Boston housing inspection information ↗
              </a>
            </div>
          )}
        </Bento>
      </div>
      <NeighborhoodEvidence key={home.area} area={home.area} />
      <div className="decision-close">
        <div>
          <h2>A clearer record — not a final verdict.</h2>
          <p>Unknown is neutral. Evidence first. Decision yours.</p>
        </div>
        <Button
          kind="outline"
          onClick={() => {
            downloadSummary(home, [
              ...landlordQuestions,
              ...questions.map(
                (q, i) => (checked[i] ? "Reviewed: " : "Still to check: ") + q,
              ),
              ...(notes ? ["My note: " + notes] : []),
            ]);
            notify("Sample decision summary downloaded.");
          }}
        >
          Save decision summary →
        </Button>
      </div>
      <a
        className="external-link"
        href="https://www.zillow.com/boston-ma/rentals/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Continue to external rental search ↗
      </a>
      <p className="small muted">
        No booking, payment or referral fee in this demo.
      </p>
    </main>
  );
}

/** Syntax: saved IDs filter one shared collection; opt-in controls profiles.
 * Logic: no student is contacted; introductions remain local previews.
 * Connection: supporting flow inherits the CIVUE design and public context. */
export function Shortlist(context: DemoContext) {
  const matches = context.preferences.quiet
    ? roommates
    : [...roommates].reverse();
  return (
    <main className="civue-page shortlist-page">
      <Heading
        title="Keep what matters."
        subtitle={
          "Your shortlist / " +
          context.saved.length +
          (context.examples ? " sample homes" : " listing snapshots")
        }
      />
      {context.saved.length > 0 && (
        <p className="status-row">
          <Status>{context.saved.length} saved · this browser only</Status>
          <Status tone="unknown">Availability unverified</Status>
        </p>
      )}
      {context.saved.length > 0 && <CompareProgress context={context} />}
      <div className="saved-grid">
        {context.homes
          .filter((home) => context.saved.includes(home.id))
          .map((home) => (
            <Bento key={home.id}>
              <Listing home={home} context={context} />
              <Button
                kind="outline"
                onClick={() => context.addCompare(home.id)}
              >
                Compare this home
              </Button>
              <NeighborhoodEvidence area={home.area} compact />
            </Bento>
          ))}
      </div>
      {!context.saved.length && (
        <Bento className="empty-state">
          <h2>Your shortlist starts with one home.</h2>
          <p>Save a home on Explore, then compare it with another.</p>
          <Button onClick={() => context.navigate("explore")}>
            Back to explore →
          </Button>
        </Bento>
      )}
      {!context.saved.length && (
        <NeighborhoodEvidence area={context.home.area} compact />
      )}
      <section className="roommates">
        <div className="roommate-heading">
          <div>
            <span className="mono">People / opt-in only</span>
            <h2>A roommate who fits your routine.</h2>
            <p>
              Fictional profiles. Preference overlap is not a compatibility
              guarantee.
            </p>
          </div>
          {/*
            Syntax: a native checkbox given `role="switch"` and an explicit `aria-checked`, so it
              is announced as a switch and still works with the keyboard and with labels.
            Logic (Handoff V2 §3, toggle contract): the roommate demo stays OFF until the visitor
              turns it on, and is labelled a future concept with fictional profiles; nothing is
              matched or sent.
            Connection: `optedIn` lives in App.tsx and resets on reload.
          */}
          <label className="check-label">
            <input
              type="checkbox"
              role="switch"
              aria-checked={context.optedIn}
              checked={context.optedIn}
              onChange={(e) => context.setOptedIn(e.target.checked)}
            />
            Show demo roommate matches
            <small>Future concept · fictional profiles · off by default</small>
          </label>
        </div>
        {context.optedIn && (
          <div className="roommate-grid">
            {matches.map((person) => (
              <Bento key={person.id}>
                <div className="initial-avatar">{person.initials}</div>
                <h3>{person.name}</h3>
                <p>{person.routine}</p>
                <div className="tag-row">
                  {person.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
                <Button
                  kind="outline"
                  onClick={() => context.introduce(person.name)}
                >
                  Preview introduction →
                </Button>
              </Bento>
            ))}
          </div>
        )}
        <p role="status">{context.introduction}</p>
      </section>
    </main>
  );
}
