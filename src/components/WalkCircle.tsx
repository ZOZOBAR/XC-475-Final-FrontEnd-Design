/**
 * @summary "Within a 15-minute walk": eight cards, each with a walking time and, for places, a
 *   list the visitor can open.
 * Syntax: a function component; `useState` holds which card's list is open (one at a time) and
 *   whether that list is shown in full;
 *   `aria-expanded` and `aria-controls` tie each button to its list for screen readers.
 * Logic: each card shows the nearest place's walking minutes and how many are in range. A card
 *   with places gets a "Show all" button that opens the full list (name and minutes) inside the
 *   card. When nothing of that kind is inside 15 minutes the card says so and names the nearest
 *   one further away. T stop and BU show their one routed time and name. Unknown stays "—".
 * Connection: src/data/walkCircle.ts getWalkCircle(); evidence from useFullEvidence(); places
 *   from useWalkPlaces() (public/walk/<area>.json). Styles: .walk-* in
 *   src/styles/redesign-pages.css. Rendered by src/pages/PropertyPage.tsx.
 */
import { useState } from "react";
import type { Home } from "../data/demo";
import { getWalkCircle, walkCategories } from "../data/walkCircle";
import { useFullEvidence } from "../data/useListingEvidence";
import { useWalkPlaces } from "../data/walkPlaces";

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
const LIST_LIMIT = 12;

export function WalkCircle({ home }: { home: Home }) {
  const walk = getWalkCircle(home, useFullEvidence(home), useWalkPlaces(home));
  const [open, setOpen] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const ready = walk.status === "ok";
  return (
    <section className="walk-circle" aria-labelledby="walk-circle-title">
      <header className="walk-circle-head">
        <h2 id="walk-circle-title">Within a 15-minute walk</h2>
        <p className="supporting-text">Around this home's approximate location.</p>
      </header>
      <ul className="walk-grid">
        {walkCategories.map((c) => {
          const p = walk.places[c.id];
          const min = ready ? p.nearestMinutes : null;
          const list = ready ? (p.list ?? []) : [];
          const noneInRange = ready && p.count === 0;
          const isOpen = open === c.id;
          const listId = "walk-list-" + c.id;
          return (
            <li
              key={c.id}
              className={"walk-card" + (min === null && !noneInRange ? " is-pending" : "") + (isOpen ? " is-open" : "")}
            >
              <span className="walk-label">
                <img src={emoji(c.icon)} alt="" width={28} height={28} loading="lazy" />
                {c.label}
              </span>
              <strong className="walk-value">
                {min !== null ? min + " min" : noneInRange ? "None" : "—"}
                {min !== null && p.count !== null && <small>nearest · {p.count} in range</small>}
                {min !== null && p.count === null && p.nearestName && <small>{p.nearestName}</small>}
                {noneInRange && <small>within 15 min</small>}
              </strong>
              <span className="walk-bar" aria-hidden="true">
                <span style={{ width: min === null ? 0 : Math.min(min / 15, 1) * 100 + "%" }} />
              </span>
              {/* Syntax: rendered only when the category has none in range but a routed nearest
                  one. Logic: say plainly how far the nearest one is instead of leaving a gap.
                  Connection: `beyond` from getWalkCircle(). */}
              {noneInRange && p.beyond && (
                <span className="walk-beyond">
                  Nearest: {p.beyond.name}, {p.beyond.minutes} min
                </span>
              )}
              {/* Syntax: a toggle button and the list it controls. Logic: one list open at a
                  time; the list shows the nearest LIST_LIMIT places in range and a second button
                  shows the rest, so every place can be read. Connection: `list` from getWalkCircle(). */}
              {list.length > 0 && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary walk-toggle"
                    aria-expanded={isOpen}
                    aria-controls={listId}
                    onClick={() => {
                      setOpen(isOpen ? null : c.id);
                      setFull(false);
                    }}
                  >
                    {isOpen ? "Hide list" : list.length === 1 ? "Show name" : "Show all " + list.length}
                  </button>
                  {isOpen && (
                    <ul className="walk-list" id={listId} aria-label={c.label + " within a 15-minute walk"}>
                      {(full ? list : list.slice(0, LIST_LIMIT)).map((place, i) => (
                        <li key={place.name + i}>
                          <span>{place.name}</span>
                          <span className="walk-list-min">{place.minutes} min</span>
                        </li>
                      ))}
                      {!full && list.length > LIST_LIMIT && (
                        <li className="walk-list-more">
                          <button type="button" className="btn btn-secondary walk-toggle" onClick={() => setFull(true)}>
                            Show {list.length - LIST_LIMIT} more
                          </button>
                        </li>
                      )}
                    </ul>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {ready ? (
        <p className="source-line">{walk.source} · {walk.retrievedAt?.slice(0, 10)}</p>
      ) : (
        <p className="walk-note">Walk times are on the way. Until they're added, nothing here is estimated.</p>
      )}
    </section>
  );
}
