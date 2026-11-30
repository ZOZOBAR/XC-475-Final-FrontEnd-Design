import type { DemoContext } from "../screens";
import { HomeCard } from "./HomeCard";

/**
 * @summary Shortlist page (Figma 06 · Shortlist 677:409, empty state 677:477).
 * Syntax: function component; saved homes come from context.saved.
 * Logic: saved homes each with a "compare" checkbox; when two are ticked a brown bar offers
 *   "Compare these two". With nothing saved, one sentence and one button. The old public-context
 *   card and the fictional roommate feature are not shown here any more.
 * Connection: App.tsx "shortlist" screen; checkboxes use context.toggleCompare.
 */
export function ShortlistPage(context: DemoContext) {
  const savedHomes = context.homes.filter((h) => context.saved.includes(h.id));

  if (!savedHomes.length)
    return (
      <main className="page shortlist-page-v3">
        <section className="empty-panel empty-panel-large">
          <h1>Nothing saved yet</h1>
          <p className="supporting-text">Tap the heart on any home to keep it here.</p>
          <button className="btn btn-primary" onClick={() => context.navigate("explore")}>
            Find homes for you
          </button>
        </section>
      </main>
    );

  const picked = context.compare.filter((id) => context.saved.includes(id));
  return (
    <main className="page shortlist-page-v3">
      {/* Section: page header */}
      <header className="page-header">
        <h1>Your shortlist</h1>
        <p className="supporting-text">
          {savedHomes.length} saved {savedHomes.length === 1 ? "home" : "homes"}. Pick two to compare.
        </p>
      </header>

      {/* Section: saved homes with compare checkboxes */}
      <ul className="shortlist">
        {savedHomes.map((h) => (
          <li key={h.id}>
            <label className="compare-check">
              <input
                type="checkbox"
                checked={context.compare.includes(h.id)}
                onChange={() => context.toggleCompare(h.id)}
              />
              <span className="sr-only">Compare {h.title}</span>
            </label>
            <HomeCard home={h} context={context} />
          </li>
        ))}
      </ul>

      {/* Section: compare bar, shown once two homes are picked */}
      {picked.length >= 2 && (
        <div className="compare-bar" role="region" aria-label="Compare selection">
          <span>{picked.length} homes selected</span>
          <button className="btn btn-primary" onClick={() => context.navigate("compare")}>
            Compare these {picked.length === 2 ? "two" : picked.length} →
          </button>
        </div>
      )}
    </main>
  );
}
