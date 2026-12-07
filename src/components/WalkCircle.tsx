import type { Home } from "../data/demo";
import { getWalkCircle, walkCategories } from "../data/walkCircle";
import { useFullEvidence } from "../data/useListingEvidence";

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;

/**
 * @summary "Within a 15-minute walk" on a home's page (Figma 08v4, reserved for the data team).
 * Syntax: one <section> with a list of eight cards; each card is an icon, a label, a number and a
 *   0–15 minute bar. `places[id].nearestMinutes` drives both the number and the bar width.
 * Logic: while the record is "pending" (no source yet) every card shows "—" and an empty bar, and
 *   one line explains why; nothing is estimated. When data arrives the same cards fill in, with
 *   the source and date in small caps underneath.
 * Connection: rendered by Property() in src/screens.tsx after the map row; data contract in
 *   src/data/walkCircle.ts; icons in public/design/emoji; styles in redesign-pages.css §20.
 */
export function WalkCircle({ home }: { home: Home }) {
  /* Syntax: a hook returning the home's full evidence once its area file has loaded.
     Logic: the nearest T stop comes with the slim card evidence; the BU walk needs the full file,
     so that card fills in a moment later. Sample homes have no evidence and stay "pending".
     Connection: src/data/useListingEvidence.ts; getWalkCircle() in src/data/walkCircle.ts. */
  const walk = getWalkCircle(home, useFullEvidence(home));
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
          return (
            <li key={c.id} className={"walk-card" + (min === null ? " is-pending" : "")}>
              <span className="walk-label">
                <img src={emoji(c.icon)} alt="" width={28} height={28} loading="lazy" />
                {c.label}
              </span>
              <strong className="walk-value">
                {min === null ? "—" : min + " min"}
                {min !== null && p.count !== null && (
                  <small>nearest · {p.count} in range</small>
                )}
              </strong>
              <span className="walk-bar" aria-hidden="true">
                <span style={{ width: min === null ? 0 : Math.min(min / 15, 1) * 100 + "%" }} />
              </span>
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
