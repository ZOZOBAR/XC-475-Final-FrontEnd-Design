import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { BuildingIndex } from "../../backend/address.mjs";
import { BuildingCards } from "../components/BuildingCheck";
import { ListingEvidenceSection } from "../components/ListingEvidence";
import { ListingReviewCard } from "../components/ListingReviewCard";
import { StatusLabel } from "../components/StatusLabel";
import { WalkCircle } from "../components/WalkCircle";
import { Emoji } from "../components/BrandUi";
import { heightSourceLabel } from "../components/mapGame";
import { loadBuildingIndex } from "../data/buildingLookup";
import { bedsLabel, money } from "../data/demo";
import { fairRentText, flagLabel, scoreText } from "../data/evidenceText";
import { isdFor, isdWindow } from "../data/isdViolations";
import { evidenceMeta } from "../data/listingEvidence";
import { postedLabel } from "../pages/HomeCard";
import type { AreaBuilding, AttachedHome } from "./buildings";
import { pinToRoof, type CardFrame } from "./roofAnchor";
import type { SceneLayer } from "./sceneLayer";
import { touchScreen } from "./touch";
import "./roofCardSources.css";

/**
 * @summary React side of the roof anchor: hands the elements to roofAnchor.ts once they exist.
 * Syntax: a hook that only READS the refs inside an effect; the per-frame style writes happen in
 *   the plain function `pinToRoof`, outside React. Logic and Connection: see src/map/roofAnchor.ts.
 */
function useRoofAnchor(
  scene: SceneLayer,
  stage: RefObject<HTMLElement | null>,
  box: RefObject<HTMLElement | null>,
  stem: RefObject<HTMLElement | null>,
  anchor: [number, number],
  altitude: number,
  frame?: RefObject<CardFrame>,
) {
  useEffect(() => {
    if (!box.current || !stage.current) return;
    return pinToRoof(scene, stage.current, box.current, stem.current, anchor, altitude, frame?.current);
  }, [scene, stage, box, stem, anchor, altitude, frame]);
}

/**
 * @summary The size the visitor gave the roof card, remembered for the visit (brief 17 A2).
 * Syntax: sessionStorage keeps a small JSON object until the tab closes; `try` because storage
 *   can be blocked. `w`/`h` are the floating card's size, `dockH` the docked card's height.
 * Logic: the next building's card opens at the size the visitor chose; "Reset" forgets it.
 * Connection: RoofCard below; the CSS variables --nx-w, --nx-h and --nx-dock-h in mapNext.css.
 */
type CardSize = { w?: number; h?: number; dockH?: number };
const SIZE_KEY = "nestq-roof-card-size";
const MIN_W = 300, MIN_H = 240, STEP = 24;
function loadSize(): CardSize {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SIZE_KEY) ?? "{}") as CardSize;
    const n = (v: unknown) => (typeof v === "number" && v >= 200 && v <= 4000 ? Math.round(v) : undefined);
    return { w: n(saved.w), h: n(saved.h), dockH: n(saved.dockH) };
  } catch {
    return {};
  }
}
function saveSize(size: CardSize) {
  try {
    if (size.w || size.h || size.dockH) sessionStorage.setItem(SIZE_KEY, JSON.stringify(size));
    else sessionStorage.removeItem(SIZE_KEY);
  } catch {
    /* storage blocked: the size lasts until this card closes */
  }
}
const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(Math.max(lo, hi), v)));

const rentRange = (homes: AttachedHome[]) => {
  const rents = homes.map((h) => h.home.rent);
  const lo = Math.min(...rents),
    hi = Math.max(...rents);
  return lo === hi ? money(lo) : money(lo) + " to " + money(hi);
};
/** "2026-09" -> "Sep 2026", the same form the listing cards use (HomeCard.postedLabel). */
const periodLabel = (period: string) => {
  const d = new Date(period + "-15T12:00:00Z");
  return Number.isNaN(d.getTime()) ? period : d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
};
const since = (start: string | null | undefined) => (start?.startsWith("2021-12") ? "December 2021" : (start?.slice(0, 4) ?? "2022"));
const metresAway = (m: number | null | undefined) => (m == null ? null : m < 1000 ? "about " + Math.round(m / 10) * 10 + " m away" : "about " + (m / 1000).toFixed(1) + " km away");

/**
 * @summary The small label that grows from the roof of the building the visitor is close to.
 * Syntax: `pointer-events: none` (CSS) so it never steals the pointer from the building under it.
 * Logic: the address when the City has one, the number of homes listed and of City reports, and
 *   what to do next. Connection: MapNext.tsx shows it for the focus "candidate" (focus.ts).
 */
export function RoofTag({ building, scene, stage }: { building: AreaBuilding; scene: SceneLayer; stage: RefObject<HTMLElement | null> }) {
  const box = useRef<HTMLDivElement>(null),
    stem = useRef<HTMLDivElement>(null);
  useRoofAnchor(scene, stage, box, stem, building.anchor, building.height);
  const b = building.parcels[0]?.building;
  const reports = b?.records.rentsmart.total ?? 0;
  return (
    <>
      <div ref={stem} className="nx-stem" aria-hidden="true" />
      <div ref={box} className="nx-roof-tag" data-footprint={building.footprintId}>
        <strong>{b?.address ?? "Building"}</strong>
        <span>
          {building.homes.length > 0 ? building.homes.length + (building.homes.length === 1 ? " home listed" : " homes listed") + " · " : ""}
          {b ? reports + (reports === 1 ? " city report" : " city reports") : "no City housing record"}
        </span>
        {/* Syntax: a ternary on the pointer kind. Logic: a phone has no click; say "Tap". Connection: touch.ts. */}
        <em>{touchScreen() ? "Tap" : "Click"} the building to open its card</em>
      </div>
    </>
  );
}

type TabId = "homes" | "records" | "around" | "sources";

/**
 * @summary The roof card: everything the site already shows for one building and the homes
 *   listed in it, grown out of the building's roof (brief 16 part A).
 * Syntax: a labelled dialog (not modal: the map stays usable) with four tabs; `useState` holds
 *   the tab and the ONE expanded home panel (`{ id, kind }`), so two AI boxes are never open.
 * Logic: a short summary first (homes, City reports, building-code violations, flags), then tabs:
 *   Homes (each listed home with its rent against HUD fair rent, an "AI review" button that mounts
 *   the site's own ListingReviewCard, and "All evidence", the site's own ListingEvidenceSection),
 *   Records (the Landlords page's three BuildingCards for each joined parcel, plus open
 *   building-code items), Around (T stop, walk to BU, park, shops, road, area-level safety, the
 *   15-minute walk) and Sources (every source with its date, and how the join was made).
 *   Honesty: "In this building" only for a verified match, "Listed near this building" otherwise;
 *   a building with no record says so; nothing is written twice or invented here.
 *   Esc and the close button dismiss it; focus moves to the card when the visitor opened it.
 * Connection: MapNext.tsx renders it for focus.ts's open building; data from buildings.ts;
 *   AI goes through the existing ListingReviewCard -> src/data/aiApi.ts, nothing new.
 */
export function RoofCard({
  building,
  areaName,
  scene,
  stage,
  takeFocus,
  onClose,
  onHomeOpen,
}: {
  building: AreaBuilding;
  areaName: string;
  scene: SceneLayer;
  stage: RefObject<HTMLElement | null>;
  takeFocus: boolean;
  onClose: () => void;
  onHomeOpen?: (id: string) => void;
}) {
  const box = useRef<HTMLElement>(null),
    stem = useRef<HTMLDivElement>(null);
  const frame = useRef<CardFrame>({ free: null });
  useRoofAnchor(scene, stage, box, stem, building.anchor, building.height + 4, frame);
  const [size, setSize] = useState<CardSize>(loadSize);
  const [moved, setMoved] = useState(false);
  const custom = moved || Boolean(size.w || size.h || size.dockH);
  /** Syntax: writes the size as CSS variables on the card (mapNext.css reads them).
   *  Logic: used on every pointer move while dragging, so no React state changes per move. */
  const paint = (el: HTMLElement, next: CardSize) => {
    const put = (name: string, v: number | undefined) => (v ? el.style.setProperty(name, v + "px") : el.style.removeProperty(name));
    put("--nx-w", next.w);
    put("--nx-h", next.h);
    put("--nx-dock-h", next.dockH);
  };
  const commit = (next: CardSize) => {
    setSize(next);
    saveSize(next);
  };
  /**
   * @summary Dragging the card: by its grip to resize it, by its header to move it.
   * Syntax: pointer capture keeps the drag going when the pointer leaves the handle;
   *   `stopPropagation` + `preventDefault` keep the drag from reaching the map, so the map
   *   never moves underneath. Sizes are written straight to the element while dragging and put
   *   in React state once, on release.
   * Logic: floating card: the top-left corner stays where it is and the bottom-right corner
   *   follows the pointer; from then on the card stays where the visitor left it, still tied to
   *   its roof by the stem. Docked card (narrow map): only the height changes, from the top
   *   edge. Limits: never smaller than 300 by 240, never larger than the map.
   * Connection: roofAnchor.ts places the card (`frame.free`); the grip and header below.
   */
  const drag = (e: React.PointerEvent<HTMLElement>, kind: "resize" | "move") => {
    const el = box.current,
      host = stage.current;
    if (!el || !host || e.button !== 0) return;
    if (kind === "move" && (e.target as HTMLElement).closest("button, a, input")) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const hostBox = host.getBoundingClientRect(),
      r = el.getBoundingClientRect();
    const docked = el.dataset.docked === "true";
    if (docked && kind === "move") return;
    const start = { x: e.clientX, y: e.clientY, w: r.width, h: r.height, left: r.left - hostBox.left, top: r.top - hostBox.top };
    let next: CardSize = { ...size };
    if (!docked) frame.current.free = { left: start.left, top: start.top };
    el.classList.add("is-dragging");
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x,
        dy = ev.clientY - start.y;
      if (kind === "move") frame.current.free = { left: start.left + dx, top: start.top + dy };
      else if (docked) next = { ...next, dockH: clamp(start.h - dy, MIN_H, host.clientHeight - 16) };
      else next = { ...next, w: clamp(start.w + dx, MIN_W, host.clientWidth - 8 - start.left), h: clamp(start.h + dy, MIN_H, host.clientHeight - 8 - start.top) };
      paint(el, next);
      frame.current.place?.();
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      el.classList.remove("is-dragging");
      if (kind === "resize") commit(next);
      if (!docked) setMoved(true);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };
  /** Syntax: arrow keys on the grip. Logic: the keyboard way to resize: 24 px a press; Home resets. */
  const keyResize = (e: React.KeyboardEvent<HTMLElement>) => {
    const el = box.current,
      host = stage.current;
    if (!el || !host) return;
    if (e.key === "Home") {
      e.preventDefault();
      return resetFrame();
    }
    const d: Record<string, [number, number]> = { ArrowRight: [STEP, 0], ArrowLeft: [-STEP, 0], ArrowDown: [0, STEP], ArrowUp: [0, -STEP] };
    if (!(e.key in d)) return;
    e.preventDefault();
    e.stopPropagation();
    const r = el.getBoundingClientRect();
    const [dw, dh] = d[e.key];
    const next: CardSize =
      el.dataset.docked === "true"
        ? { ...size, dockH: clamp(r.height - dh, MIN_H, host.clientHeight - 16) }
        : { ...size, w: clamp(r.width + dw, MIN_W, host.clientWidth - 16), h: clamp(r.height + dh, MIN_H, host.clientHeight - 16) };
    paint(el, next);
    commit(next);
  };
  const resetFrame = () => {
    frame.current.free = null;
    if (box.current) paint(box.current, {});
    commit({});
    setMoved(false);
    frame.current.place?.();
  };
  const [tab, setTab] = useState<TabId>(building.homes.length ? "homes" : "records");
  const [expanded, setExpanded] = useState<{ id: string; kind: "review" | "evidence" } | null>(null);
  const [parcel, setParcel] = useState(0);
  const [meta, setMeta] = useState<BuildingIndex | null>(null);
  useEffect(() => {
    let active = true;
    loadBuildingIndex().then((m) => active && setMeta(m)).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (takeFocus) box.current?.focus({ preventScroll: true });
  }, [takeFocus, building.footprintId]);

  const joined = building.parcels[Math.min(parcel, building.parcels.length - 1)];
  const b = joined?.building;
  const isd = b ? isdFor(b.id) : undefined;
  const reports = b?.records.rentsmart.total ?? 0;
  const listingsPeriod = periodLabel(evidenceMeta.sources.listings.period);
  const title = b?.address ?? "Building without a City housing record";
  const first = building.homes[0];
  const ev = first?.evidence;
  const tabs: { id: TabId; label: string }[] = [
    { id: "homes", label: "Homes" + (building.homes.length ? " (" + building.homes.length + ")" : "") },
    { id: "records", label: "Records" },
    { id: "around", label: "Around" },
    { id: "sources", label: "Sources" },
  ];
  const toggle = (id: string, kind: "review" | "evidence") => setExpanded((e) => (e?.id === id && e.kind === kind ? null : { id, kind }));
  const row = (icon: string, label: string, value: ReactNode) => (
    <li>
      <Emoji name={icon} />
      <div>
        <strong>{label}</strong>
        <span>{value}</span>
      </div>
    </li>
  );

  return (
    <>
      <div ref={stem} className="nx-stem is-card" aria-hidden="true" />
      <article
        ref={box}
        className="nx-roof-card"
        role="dialog"
        aria-label={"Building card: " + title}
        tabIndex={-1}
        data-footprint={building.footprintId}
        data-custom={custom || undefined}
        style={{ "--nx-w": size.w ? size.w + "px" : undefined, "--nx-h": size.h ? size.h + "px" : undefined, "--nx-dock-h": size.dockH ? size.dockH + "px" : undefined } as React.CSSProperties}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
      >
        {/* Section: the grip. Syntax: a real button, so it is reachable by keyboard; pointer
            events resize, arrow keys resize, double-click or Home returns to the default.
            Logic: bottom-right corner on a floating card, a bar on the top edge when docked. */}
        <button
          type="button"
          className="nx-card-grip"
          aria-label="Resize card. Drag, or use the arrow keys; Home or a double-click returns to the default size"
          onPointerDown={(e) => drag(e, "resize")}
          onKeyDown={keyResize}
          onDoubleClick={resetFrame}
        />
        <header className="nx-card-head" onPointerDown={(e) => drag(e, "move")}>
          <div>
            <h3>{title}</h3>
            <p className="supporting-text">
              {[areaName, b?.buildingType.value, b?.yearBuilt.value ? "built " + b.yearBuilt.value : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          {custom && (
            <button type="button" className="nx-card-reset nestq-interactive" onClick={resetFrame}>
              Reset size
            </button>
          )}
          <button type="button" className="nx-card-close nestq-interactive" aria-label="Close building card" onClick={onClose}>
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>
        </header>

        {/* Section: the short summary. Logic: three facts at most, each with its own honest empty wording. */}
        <ul className="nx-card-summary">
          <li>
            <Emoji name="house" size={20} />
            {building.homes.length ? (
              <span><strong>{building.homes.length}</strong> {building.homes.length === 1 ? "home" : "homes"} listed here in {listingsPeriod} · {rentRange(building.homes)}</span>
            ) : (
              <span>No listing snapshot at this building</span>
            )}
          </li>
          <li>
            <Emoji name="clipboard" size={20} />
            {b ? (
              <span>
                <strong>{reports}</strong> {reports === 1 ? "city report" : "city reports"} since {since(b.records.rentsmart.violationsSince ?? meta?.maintenanceWindowStart)}
                {/* Brief 18 item 6. Syntax: a small second line inside the fact. Logic: this count and the
                    building-code line below come from two different City datasets, and the AI review
                    and chat quote both ("137 City reports, including 16 housing violations" beside
                    "0 open, 1 closed" read as a contradiction). Each figure now names its source.
                    Connection: .nx-src in roofCardSources.css; the Sources tab lists the same two. */}
                <span className="nx-src">{meta?.sources.rentsmart?.label ?? "City of Boston RentSmart"}: violations, complaints and service requests of every kind</span>
              </span>
            ) : (
              <span>No residential City record joined to this building</span>
            )}
          </li>
          {b && isd && (
            <li>
              <Emoji name="wrench" size={20} />
              <span>
                Building-code violations: {isd.open + isd.closed === 0 ? "none on record" : isd.open + " open, " + isd.closed + " closed"}
                <span className="nx-src">City Inspectional Services cases{isdWindow() ? ", " + isdWindow()!.from.slice(0, 4) + " to " + isdWindow()!.to.slice(0, 4) : ""}. A separate record from the city reports above, so the two counts differ.</span>
              </span>
            </li>
          )}
          {building.parcels.length > 1 && (
            <li>
              <Emoji name="office_building" size={20} />
              <span>{building.parcels.length} City parcels share this building. These numbers are for {b?.address}; pick another under Records.</span>
            </li>
          )}
          {b?.flags.map((f) => (
            <li key={f.type} className="nx-card-flag">
              <Emoji name="warning" size={20} />
              <span>{flagLabel({ ...f, severity: "", evidence: "" })}</span>
            </li>
          ))}
        </ul>

        <div className="nx-card-tabs" role="tablist" aria-label="Building card sections">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" id={"nx-tab-" + t.id} aria-selected={tab === t.id} aria-controls="nx-tabpanel" className="nestq-interactive" onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="nx-card-body" role="tabpanel" id="nx-tabpanel" aria-labelledby={"nx-tab-" + tab}>
          {tab === "homes" && (
            building.homes.length === 0 ? (
              <p className="supporting-text">No home from the {listingsPeriod} listing snapshot is matched to this building. That does not mean nothing is for rent here.</p>
            ) : (
              <>
                <ul className="nx-home-list">
                  {building.homes.map(({ home, evidence, where }) => {
                    const fair = evidence?.fairRent;
                    const posted = postedLabel(home);
                    const open = expanded?.id === home.id ? expanded.kind : null;
                    return (
                      <li key={home.id} data-home={home.id}>
                        <div className="nx-home-main">
                          <strong>{money(home.rent)}</strong>
                          <span>/ mo · {home.beds === 0 ? "Studio" : bedsLabel(home.beds)}</span>
                          {fair && fair.deltaPct !== null && <span className="nx-home-fair">{fairRentText(fair.deltaPct)}</span>}
                        </div>
                        <p className="nx-home-meta">
                          {where === "in" ? "In this building" : "Listed near this building"} · {posted ? posted + " listing snapshot" : "Listing snapshot"} · the unit is not known
                        </p>
                        <div className="nx-home-actions">
                          <button type="button" className="btn btn-secondary" aria-expanded={open === "review"} onClick={() => toggle(home.id, "review")}>AI review</button>
                          <button type="button" className="btn btn-secondary" aria-expanded={open === "evidence"} onClick={() => toggle(home.id, "evidence")}>All evidence</button>
                          {onHomeOpen && <button type="button" className="text-link" onClick={() => onHomeOpen(home.id)}>View details</button>}
                        </div>
                        {open === "review" && (
                          evidence && typeof evidence.rent === "number" ? (
                            <div className="nx-embed">
                              <ListingReviewCard
                                evidence={evidence}
                                chat="inline"
                                subject={"From the map · " + title + " · " + money(home.rent) + " · " + (home.beds === 0 ? "Studio" : bedsLabel(home.beds))}
                                openPersona={() => window.dispatchEvent(new CustomEvent("nestq:open-persona"))}
                              />
                            </div>
                          ) : (
                            <p className="supporting-text">The review needs this home's full records, which have not loaded. Open the home's page to read it.</p>
                          )
                        )}
                        {open === "evidence" && (
                          <div className="nx-embed">
                            <ListingEvidenceSection home={home} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p className="source-line">MAPC listings, {listingsPeriod} · an ad may no longer be available</p>
              </>
            )
          )}

          {tab === "records" && (
            b ? (
              <>
                {building.parcels.length > 1 && (
                  <div className="nx-parcel-pick" role="group" aria-label="City parcels in this building">
                    {building.parcels.map((p, i) => (
                      <button key={p.building.id} type="button" className="nestq-interactive" aria-pressed={i === parcel} onClick={() => setParcel(i)}>{p.building.address}</button>
                    ))}
                  </div>
                )}
                <div className="nx-embed nx-records">
                  <BuildingCards key={b.id} building={b} />
                </div>
                {isd && isd.openItems.length > 0 && (
                  <ul className="evidence-open-items">
                    {isd.openItems.map((item, i) => (
                      <li key={i}>Open{item[0] ? " since " + item[0] : ""}: {item[2] || item[1]}</li>
                    ))}
                  </ul>
                )}
                {b.yearBuilt.note && <p className="supporting-text">{b.yearBuilt.note}</p>}
              </>
            ) : (
              <p className="supporting-text">
                No residential City record is joined to this outline. It may be a college, shop, office or garage. NestQ keeps violation history for residential buildings only, so there is none to show here.
              </p>
            )
          )}

          {tab === "around" && (
            <>
              <ul className="status-rows">
                {ev?.nearby.tStop.name
                  ? row("metro", "Nearest T stop", ev.nearby.tStop.name + (ev.nearby.tStop.walkMin != null ? " · " + ev.nearby.tStop.walkMin + " min walk (routed)" : ""))
                  : b?.nearby.tStop?.name
                    ? row("metro", "Nearest T stop", [b.nearby.tStop.name, metresAway(b.nearby.tStop.distM), "straight line"].filter(Boolean).join(" · "))
                    : row("metro", "Nearest T stop", <StatusLabel status="data_unavailable" />)}
                {ev?.commute?.routedMin != null && row("person_walking", "Walk to " + ev.commute.destination, ev.commute.routedMin + " min walk · no transit times yet")}
                {(ev?.nearby.park.name || b?.nearby.park?.name) && row("deciduous_tree", "Nearest park", [ev?.nearby.park.name ?? b?.nearby.park?.name, metresAway(ev?.nearby.park.distM ?? b?.nearby.park?.distM)].filter(Boolean).join(" · "))}
                {ev?.nearby.grocery.name && row("shopping_cart", "Grocery", [ev.nearby.grocery.name, metresAway(ev.nearby.grocery.distM)].filter(Boolean).join(" · "))}
                {ev?.nearby.cafe.name && row("hot_beverage", "Café", [ev.nearby.cafe.name, metresAway(ev.nearby.cafe.distM)].filter(Boolean).join(" · "))}
                {b?.nearby.majorRoad?.distM != null && row("motorway", "Nearest major road", [b.nearby.majorRoad.name, b.nearby.majorRoad.kind, metresAway(b.nearby.majorRoad.distM)].filter(Boolean).join(" · "))}
                {b && b.ratings.quiet.score !== null && row("crescent_moon", "Quiet · " + b.ratings.quiet.score + "/10", <>{b.ratings.quiet.basis} <span className="status-label" data-status="not_verified">Estimate</span></>)}
                {ev?.ratings.safety && scoreText(ev.ratings.safety) && row("information", "Safety · " + areaName + " as a whole", "Provisional, the same for every home in " + areaName + ", not about this building")}
              </ul>
              <p className="supporting-text">Distances are straight-line unless they say routed. Quiet comes from road type and noise reports, not a sound measurement.</p>
              {first && (
                <details className="fold-row fold-outline">
                  <summary>15-minute walk from the home listed here</summary>
                  <div className="nx-embed"><WalkCircle home={first.home} /></div>
                </details>
              )}
            </>
          )}

          {tab === "sources" && (
            <ul className="nx-sources">
              <li><strong>Building outline and height</strong><span>MassGIS and City of Boston roofprints · {building.height} m ({heightSourceLabel(building.heightSource)})</span></li>
              {b && <li><strong>Building facts and owner of record</strong><span>{meta?.sources.assessment?.label ?? "City of Boston property assessment"}{meta ? " · built into NestQ " + meta.builtAt.slice(0, 10) : ""}</span></li>}
              {b && <li><strong>City reports</strong><span>{meta?.sources.rentsmart?.label ?? "City of Boston RentSmart"}{meta?.sources.rentsmart?.period ? " · " + meta.sources.rentsmart.period : ""}. It does not say whether a report was resolved.</span></li>}
              {b && <li><strong>Building-code violations</strong><span>City of Boston Inspectional Services{isdWindow() ? " · " + isdWindow()!.from + " to " + isdWindow()!.to : ""}</span></li>}
              {building.homes.length > 0 && <li><strong>Homes listed</strong><span>MAPC rental listings · {listingsPeriod} · evidence built {evidenceMeta.capturedAt.slice(0, 10)}</span></li>}
              {building.homes.length > 0 && <li><strong>Fair rent</strong><span>{evidenceMeta.sources.safmr.kind}</span></li>}
              <li>
                <strong>How this card was put together</strong>
                <span>
                  {joined
                    ? joined.join === "inside"
                      ? "The City parcel's centre point lies inside this outline."
                      : "No parcel centre lies inside this outline; the nearest one within 12 m is used."
                    : "No residential parcel centre lies in or beside this outline."}{" "}
                  {building.homes.length > 0 ? "A home is shown here only through a verified match to this parcel, or as “near” when it is not verified." : ""} An owner of record is not necessarily who manages the building, and a report is not a repair status.
                </span>
              </li>
            </ul>
          )}
        </div>
      </article>
    </>
  );
}
