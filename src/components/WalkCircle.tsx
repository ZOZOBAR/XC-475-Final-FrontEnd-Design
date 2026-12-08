import { useEffect, useRef, useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import type { Home } from "../data/demo";
import { getWalkCircle, walkCategories, type WalkCategory } from "../data/walkCircle";
import { useFullEvidence } from "../data/useListingEvidence";
import { useWalkPlaces, type NearbyPlace } from "../data/walkPlaces";

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
const LIST_LIMIT = 6;
/* Motion (Figma H′ 886:159): 280 ms on the emphasized curve; the other tiles start 20 ms apart;
   list rows fade up after the card has mostly grown. MotionConfig reducedMotion="user" (App.tsx)
   turns the movement into an instant change for people who ask for less motion. */
const EASE = [0.2, 0, 0, 1] as const;
const grow = { duration: 0.28, ease: EASE };

/**
 * @summary Google Maps walking directions from the home's approximate pin to one place.
 * Syntax: URLSearchParams builds the documented `maps/dir/?api=1` link; numbers only, no names.
 * Logic: only when both ends have real coordinates (place points are saved by the walk import since
 *   Dec 7 evening); otherwise no link, never a name search that could land on a same-name chain.
 * Connection: rows in the open card below; centre from getWalkCircle() (listing pin, approximate).
 */
function placeLink(from: { lat: number; lng: number } | null, place: NearbyPlace): string | null {
  if (!from || place.lat === undefined || place.lng === undefined) return null;
  const q = new URLSearchParams({ api: "1", origin: from.lat + "," + from.lng, destination: place.lat + "," + place.lng, travelmode: "walking" });
  return "https://www.google.com/maps/dir/?" + q.toString();
}

/**
 * @summary "Within a 15-minute walk": eight small tiles; "Show all" opens one as the main card.
 * Syntax: <LayoutGroup> + `layout` on every tile lets motion animate each box from its old place
 *   and size to its new one with transforms (FLIP), so nothing jumps; `open` holds the open id.
 * Logic (Siyu, Dec 7, Figma H′): small by default. Opening a category makes it span two columns and
 *   the full height, with a distance ladder (one dot per place, 0–15 min) and the list of places
 *   (↗ walking directions where the place's point is known); the other seven glide into a quiet
 *   column of pills. One open at a time; Esc or ✕ closes; a pill opens its own category. On phones
 *   the open card takes its full row and the tiles after it slide down (CSS .walk-grid.has-open).
 *   Times are routed to the listing's approximate pin; nothing is estimated (status text otherwise).
 * Connection: PropertyPage.tsx (right under the listing review) and the legacy screen in
 *   src/screens.tsx; data from src/data/walkCircle.ts + walkPlaces.ts; styles .walk-* in
 *   src/styles/redesign-pages.css; tests/v4-demo-path.spec.ts.
 */
export function WalkCircle({ home }: { home: Home }) {
  const walk = getWalkCircle(home, useFullEvidence(home), useWalkPlaces(home));
  const [open, setOpen] = useState<WalkCategory | null>(null);
  const [full, setFull] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const ready = walk.status === "ok";

  /* Syntax: a keydown listener while a card is open. Logic: Esc closes it, as the ✕ does.
     Connection: `open` state above. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  /* Syntax: focus() after the open card renders. Logic: keyboard and screen-reader users land on the
     card's title, not back at the top. Connection: titleRef on the open card's <h3>. */
  useEffect(() => {
    if (open) titleRef.current?.focus({ preventScroll: true });
  }, [open]);

  const toggle = (id: WalkCategory) => {
    setOpen((cur) => (cur === id ? null : id));
    setFull(false);
    setHover(null);
  };

  return (
    <section className="walk-circle" aria-labelledby="walk-circle-title">
      <header className="walk-circle-head">
        <h2 id="walk-circle-title">Within a 15-minute walk</h2>
        <p className="supporting-text">Around this home's approximate location.</p>
      </header>
      <LayoutGroup id={"walk-" + home.id}>
        <ul className={"walk-grid" + (open ? " has-open" : "")}>
          {walkCategories.map((c) => {
            const p = walk.places[c.id];
            const min = ready ? p.nearestMinutes : null;
            const list = ready ? (p.list ?? []) : [];
            const noneInRange = ready && p.count === 0;
            const isOpen = open === c.id;
            const isPill = open !== null && !isOpen;
            const listId = "walk-list-" + c.id;
            // Other tiles move a little later than the main card, 20 ms apart, so the eye follows it.
            const order = isPill ? walkCategories.filter((x) => x.id !== open).findIndex((x) => x.id === c.id) : 0;
            const value = min !== null ? min + " min" : noneInRange ? "None" : "—";
            const shown = full ? list : list.slice(0, LIST_LIMIT);
            return (
              <motion.li
                key={c.id}
                layout
                transition={{ layout: { ...grow, delay: isPill ? 0.04 + order * 0.02 : 0 } }}
                className={
                  "walk-card" +
                  (min === null && !noneInRange ? " is-pending" : "") +
                  (isOpen ? " is-open" : "") +
                  (isPill ? " is-pill" : "")
                }
              >
                {/* Syntax: the label row; in pill form the whole row is one button.
                    Logic: a pill opens its own category, so switching takes one tap.
                    Connection: toggle(). */}
                {isPill ? (
                  <motion.button layout="position" type="button" className="walk-pill" onClick={() => list.length && toggle(c.id)} aria-disabled={!list.length}>
                    <img src={emoji(c.icon)} alt="" width={24} height={24} loading="lazy" />
                    <span className="walk-pill-name">{c.label}</span>
                    <strong>{value}</strong>
                    <small>{p.count ? p.count + " near" : noneInRange && p.beyond ? "→ " + p.beyond.minutes + " min" : ""}</small>
                  </motion.button>
                ) : (
                  <>
                    <motion.div layout="position" className="walk-label">
                      <img src={emoji(c.icon)} alt="" width={isOpen ? 32 : 28} height={isOpen ? 32 : 28} loading="lazy" />
                      {isOpen ? (
                        <h3 ref={titleRef} tabIndex={-1}>{c.label}</h3>
                      ) : (
                        <span>{c.label}</span>
                      )}
                      {/* Syntax: one small chip per tile (Figma: "Show all N ›"); ✕ when open.
                          Logic: aria-expanded/aria-controls tie it to the list it opens.
                          Connection: toggle(). */}
                      {list.length > 0 && (
                        <button
                          type="button"
                          className={isOpen ? "walk-close" : "walk-chip"}
                          aria-expanded={isOpen}
                          aria-controls={listId}
                          aria-label={isOpen ? "Close " + c.label : undefined}
                          onClick={() => toggle(c.id)}
                        >
                          {isOpen ? "✕" : list.length === 1 ? <><span className="chip-long">Show name</span><span className="chip-short">Name</span> ›</> : <><span className="chip-long">Show all</span><span className="chip-short">All</span> {list.length} ›</>}
                        </button>
                      )}
                    </motion.div>
                    <motion.strong layout="position" className="walk-value">
                      {isOpen ? (
                        <small className="walk-open-sub">
                          {list.length} within a 15-minute walk · nearest {min} min
                        </small>
                      ) : (
                        <>
                          {value}
                          {min !== null && p.count !== null && <small>nearest · {p.count} in range</small>}
                          {min !== null && p.count === null && p.nearestName && <small>{p.nearestName}</small>}
                          {noneInRange && <small>within 15 min</small>}
                        </>
                      )}
                    </motion.strong>
                    {!isOpen && (
                      <span className="walk-bar" aria-hidden="true">
                        <span style={{ width: min === null ? 0 : Math.min(min / 15, 1) * 100 + "%" }} />
                      </span>
                    )}
                    {/* Syntax: rendered only when none is in range but a routed nearest one exists.
                        Logic: say plainly how far the nearest one is instead of leaving a gap.
                        Connection: `beyond` from getWalkCircle(). */}
                    {noneInRange && p.beyond && (
                      <span className="walk-beyond">
                        Nearest: {p.beyond.name}, {p.beyond.minutes} min
                      </span>
                    )}
                    {isOpen && (
                      <>
                        {/* Syntax: dots placed at minutes / 15 of the line; dots at the same minute stack.
                            Logic: shows at a glance where the places cluster; the row under the pointer
                              lights its dot (amber). Decorative: the list below says the same in words.
                            Connection: `hover` state, set by the rows. */}
                        <motion.div className="walk-ladder" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2, duration: 0.2 }}>
                          <span className="walk-ladder-line" />
                          {[0, 5, 10, 15].map((m) => (
                            <span key={m} className="walk-ladder-tick" style={{ left: (m / 15) * 100 + "%" }}><small>{m} min</small></span>
                          ))}
                          {list.map((place, i) => {
                            const stack = list.slice(0, i).filter((q) => q.minutes === place.minutes).length;
                            return (
                              <i
                                key={place.name + i}
                                className={hover === i ? "is-hot" : ""}
                                style={{ left: (Math.min(place.minutes, 15) / 15) * 100 + "%", bottom: 14 + Math.min(stack, 3) * 10 + "px" }}
                              />
                            );
                          })}
                        </motion.div>
                        <ul className="walk-list" id={listId} aria-label={c.label + " within a 15-minute walk"}>
                          {shown.map((place, i) => {
                            const href = placeLink(walk.centre, place);
                            return (
                              <motion.li
                                key={place.name + i}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.16 + Math.min(i, 8) * 0.03, duration: 0.2 }}
                                onPointerEnter={() => setHover(i)}
                                onPointerLeave={() => setHover(null)}
                                className={hover === i ? "is-hot" : ""}
                              >
                                <span>{place.name}</span>
                                <span className="walk-list-min">{place.minutes} min</span>
                                {href ? (
                                  <a className="walk-go" href={href} target="_blank" rel="noopener noreferrer" aria-label={"Walking directions to " + place.name + " in Google Maps (opens a new tab)"} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>↗</a>
                                ) : (
                                  <span className="walk-go" aria-hidden="true" />
                                )}
                              </motion.li>
                            );
                          })}
                        </ul>
                        <div className="walk-open-foot">
                          {!full && list.length > LIST_LIMIT && (
                            <button type="button" className="btn btn-secondary walk-toggle" onClick={() => setFull(true)}>
                              Show {list.length - LIST_LIMIT} more
                            </button>
                          )}
                          {list.some((q) => q.lat !== undefined) && <small>↗ walking directions in Google Maps</small>}
                        </div>
                      </>
                    )}
                  </>
                )}
              </motion.li>
            );
          })}
        </ul>
      </LayoutGroup>
      {ready ? (
        /* Dec 7 night (Siyu: tidy the caption): sentence case, one line on wide screens, and the date
           never splits ("2026-12-" / "08"). Connection: .walk-source CSS. */
        <p className="source-line walk-source">{walk.source}{walk.retrievedAt && <span> · Updated {walk.retrievedAt.slice(0, 10)}</span>}</p>
      ) : (
        <p className="walk-note">Walk times are on the way. Until they're added, nothing here is estimated.</p>
      )}
    </section>
  );
}
