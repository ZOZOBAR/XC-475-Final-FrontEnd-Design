import type { DemoContext } from "../screens";
import { HomeCard } from "./HomeCard";
import { Emoji, StatusCard } from "../components/BrandUi";

/**
 * @summary Shortlist page (Figma 06 · Shortlist 677:409, empty state 677:477).
 * Syntax: function component; saved homes come from context.saved.
 * Logic (v4.1, Dec 6): a status card counts saved and picked homes and holds "Compare these two";
 *   each saved home has an "In compare" pill (Fluent check icon when on) and Remove. With nothing
 *   saved, one icon, one sentence and one button. Roommate and public-context cards stay removed.
 * Connection: App.tsx "shortlist" screen; checkboxes use context.toggleCompare.
 */
export function ShortlistPage(context: DemoContext) {
  const savedHomes = context.homes.filter((h) => context.saved.includes(h.id));

  if (!savedHomes.length)
    return (
      <main className="page shortlist-page-v3">
        <section className="empty-panel empty-panel-large">
          <Emoji name="house" size={56} />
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
        <p className="supporting-text">Homes you saved. Pick two to compare.</p>
      </header>

      {/* Syntax: StatusCard with an action. Logic: the count and the compare button live in one
          place at the top instead of a bar that appeared at the bottom. Connection: compare screen. */}
      <StatusCard
        icon="check_mark_button"
        label="Shortlist status"
        title={savedHomes.length + " " + (savedHomes.length === 1 ? "home" : "homes") + " saved · " + picked.length + " selected for compare"}
        action={
          picked.length >= 2 ? (
            <button className="btn btn-primary" onClick={() => context.navigate("compare")}>
              Compare these {picked.length === 2 ? "two" : picked.length} →
            </button>
          ) : undefined
        }
      >
        <p className="supporting-text">{picked.length >= 2 ? "Ready to narrow it down?" : "Pick " + (2 - picked.length) + " more to compare."}</p>
      </StatusCard>

      {/* Section: saved homes. Syntax: aria-pressed pill toggles compare; Remove un-saves.
          Connection: context.toggleCompare / context.toggleSave (App.tsx). */}
      <ul className="shortlist shortlist-v41">
        {savedHomes.map((h) => {
          const inCompare = context.compare.includes(h.id);
          return (
            <li key={h.id}>
              <HomeCard home={h} context={context} />
              <div className="shortlist-actions">
                <button
                  className={"compare-pill" + (inCompare ? " is-on" : "")}
                  aria-pressed={inCompare}
                  onClick={() => context.toggleCompare(h.id)}
                >
                  {inCompare ? <Emoji name="check_mark_button" size={18} /> : <span aria-hidden="true">+</span>}
                  {inCompare ? "In compare" : "Add to compare"}
                </button>
                <button className="text-link quiet-link" onClick={() => context.toggleSave(h.id)}>
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
