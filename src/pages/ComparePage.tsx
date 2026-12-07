import type { Home } from "../data/demo";
import { money, bedsLabel } from "../data/demo";
import { areaProfile } from "../data/evidence";
import type { DemoContext } from "../screens";
import { areaPhoto, areaPhotoAlt, postedLabel } from "./HomeCard";
import { Emoji, StatusCard } from "../components/BrandUi";

/**
 * @summary Compare page (Figma 05 · Compare, node 677:298).
 * Syntax: function component; `rows` is an array of label + value-per-home + optional "best" rule.
 * Logic (v4.1, Dec 6): status card with the quick take → a table whose top-left cell counts the
 *   homes and offers "+ Add a home" → icon rows, better value in green, identical rows greyed →
 *   actions → a folded list of what we cannot confirm. Fewer than two homes: a short empty state.
 * Connection: App.tsx "compare" screen; homes from context.compare; slot count context.compareSlots.
 */
export function ComparePage(context: DemoContext) {
  const chosen = context.compare
    .map((id) => context.homes.find((h) => h.id === id))
    .filter((h): h is Home => !!h);

  if (chosen.length < 2)
    return (
      <main className="page compare-page-v3">
        <header className="page-header">
          <h1>Compare homes</h1>
          <p className="supporting-text">Pick two homes to see them side by side.</p>
        </header>
        <section className="empty-panel">
          <Emoji name="bar_chart" size={48} />
          <h2>{chosen.length === 1 ? "Add one more home" : "Nothing to compare yet"}</h2>
          <p className="supporting-text">Save homes with the heart, then tick two on your shortlist.</p>
          <button className="btn btn-primary" onClick={() => context.navigate("shortlist")}>
            Open shortlist
          </button>
        </section>
      </main>
    );

  /* Syntax: min/max over the chosen homes. Logic: lowest rent and most bedrooms are "better";
     ties mark nothing. Connection: rows below and the quick take. */
  const lowRent = Math.min(...chosen.map((h) => h.rent));
  const mostBeds = Math.max(...chosen.map((h) => h.beds));
  const cheapest = chosen.find((h) => h.rent === lowRent)!;
  const other = chosen.find((h) => h !== cheapest)!;
  const quick =
    other.rent === cheapest.rent
      ? "Both homes cost the same. Compare the area and the building."
      : `${cheapest.area} is ${money(other.rent - cheapest.rent)} cheaper per month.`;
  const rows: { label: string; icon: string; value: (h: Home) => string; best?: (h: Home) => boolean }[] = [
    { label: "Monthly rent", icon: "house", value: (h) => money(h.rent), best: (h) => h.rent === lowRent && chosen.some((x) => x.rent !== lowRent) },
    { label: "Bedrooms", icon: "bed", value: (h) => bedsLabel(h.beds), best: (h) => h.beds === mostBeds && chosen.some((x) => x.beds !== mostBeds) },
    { label: "Getting around", icon: "metro", value: (h) => h.transit || "Route not verified" },
    { label: "Feel of the area", icon: "deciduous_tree", value: (h) => areaProfile(h.area).vibe },
    { label: "Posted", icon: "spiral_calendar", value: (h) => postedLabel(h) ?? "Not listed" },
  ];
  const openSlot = chosen.length < context.compareSlots;

  return (
    <main className="page compare-page-v3 compare-v41">
      {/* Section: page header */}
      <header className="page-header">
        <h1>Compare homes</h1>
        <p className="supporting-text">Side by side. The better value in each row is green.</p>
      </header>

      {/* Syntax: StatusCard (components/Ui.tsx). Logic: the quick take is the page's one sentence;
          the second line says what is still open. Connection: replaces the old eyebrow block. */}
      <StatusCard icon="bar_chart" title={quick} label="Quick take">
        <p className="supporting-text">Everything else still needs checking.</p>
      </StatusCard>

      {/* Section: comparison table. The top-left cell used to be empty; it now says how many homes
          are in the comparison and holds "+ Add a home" (Figma v4.1 Compare 750:169). Rows that are
          the same for every home are greyed so the differences stand out. */}
      <section className="compare-table" aria-label="Comparison">
        <table>
          <thead>
            <tr>
              <th scope="col" className="compare-summary-cell">
                <Emoji name="bar_chart" size={28} />
                <strong>{chosen.length} of {context.compareSlots} homes</strong>
                {openSlot ? (
                  <>
                    <span className="supporting-text">Add one more to compare {context.compareSlots} side by side.</span>
                    <button className="add-home-pill" onClick={() => context.navigate("shortlist")}>+ Add a home</button>
                  </>
                ) : (
                  <span className="supporting-text">Remove one to make room for another.</span>
                )}
              </th>
              {chosen.map((h) => (
                <th key={h.id} scope="col">
                  <img src={areaPhoto(h.area)} alt={areaPhotoAlt(h.area)} />
                  <span className="compare-name">{h.title}</span>
                  <button className="text-link" onClick={() => context.toggleCompare(h.id)}>
                    Remove
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const same = new Set(chosen.map(r.value)).size === 1;
              return (
                <tr key={r.label} className={same ? "is-same" : ""}>
                  <th scope="row"><Emoji name={r.icon} size={22} />{r.label}</th>
                  {chosen.map((h) => (
                    <td key={h.id} className={r.best?.(h) ? "is-better" : ""}>
                      {r.value(h)}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr>
              <th scope="row"><Emoji name="office_building" size={22} />Building records</th>
              {chosen.map((h) => (
                <td key={h.id}>
                  <button className="text-link" onClick={() => context.navigate("landlords")}>
                    View records →
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </section>

      {/* Section: next steps */}
      <div className="page-actions">
        <button className="btn btn-primary" onClick={() => context.navigate("landlords")}>
          Check a building →
        </button>
        <button className="btn btn-secondary" onClick={() => context.navigate("explore")}>
          Back to homes
        </button>
      </div>

      {/* Section: what we can't confirm, folded */}
      <details className="fold-row">
        <summary>What we can't confirm yet</summary>
        <p>Availability, bathrooms, heating, commute times, and whether a city record matches this exact unit.</p>
      </details>

    </main>
  );
}
