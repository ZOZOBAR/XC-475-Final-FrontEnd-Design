import type { Home } from "../data/demo";
import { money, bedsLabel } from "../data/demo";
import { areaProfile } from "../data/evidence";
import type { DemoContext } from "../screens";
import { areaPhoto, postedLabel } from "./HomeCard";

/**
 * @summary Compare page (Figma 05 · Compare, node 677:298).
 * Syntax: function component; `rows` is an array of label + value-per-home + optional "best" rule.
 * Logic: one-sentence quick take → a table of the chosen homes with the better value in each row
 *   shown in green (no extra badges) → an "Add a home" slot while there is room → a folded list
 *   of what we cannot confirm. With fewer than two homes it asks the user to pick from Shortlist.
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
  const rows: { label: string; value: (h: Home) => string; best?: (h: Home) => boolean }[] = [
    { label: "Monthly rent", value: (h) => money(h.rent), best: (h) => h.rent === lowRent && chosen.some((x) => x.rent !== lowRent) },
    { label: "Bedrooms", value: (h) => bedsLabel(h.beds), best: (h) => h.beds === mostBeds && chosen.some((x) => x.beds !== mostBeds) },
    { label: "Getting around", value: (h) => h.transit || "Not listed" },
    { label: "Feel of the area", value: (h) => areaProfile(h.area).vibe },
    { label: "Posted", value: (h) => postedLabel(h) ?? "Not listed" },
  ];
  const openSlot = chosen.length < context.compareSlots;

  return (
    <main className="page compare-page-v3">
      {/* Section: page header */}
      <header className="page-header">
        <h1>Compare homes</h1>
        <p className="supporting-text">Side by side. The better value in each row is in green.</p>
      </header>

      {/* Section: quick take */}
      <section className="quick-take">
        <p className="eyebrow">Quick take</p>
        <h2>{quick}</h2>
      </section>

      {/* Section: comparison table */}
      <section className="compare-table" aria-label="Comparison">
        <table>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Detail</span></th>
              {chosen.map((h) => (
                <th key={h.id} scope="col">
                  <img src={areaPhoto(h.area)} alt="" />
                  <span className="compare-name">{h.title}</span>
                  <button className="text-link" onClick={() => context.toggleCompare(h.id)}>
                    Remove
                  </button>
                </th>
              ))}
              {openSlot && (
                <th scope="col">
                  <button className="add-slot" onClick={() => context.navigate("shortlist")}>
                    <strong>+ Add a home</strong>
                    <span>From your shortlist</span>
                  </button>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                {chosen.map((h) => (
                  <td key={h.id} className={r.best?.(h) ? "is-better" : ""}>
                    {r.value(h)}
                  </td>
                ))}
                {openSlot && <td aria-hidden="true" />}
              </tr>
            ))}
            <tr>
              <th scope="row">Building records</th>
              {chosen.map((h) => (
                <td key={h.id}>
                  <button className="text-link" onClick={() => context.navigate("landlords")}>
                    View public records →
                  </button>
                </td>
              ))}
              {openSlot && <td aria-hidden="true" />}
            </tr>
          </tbody>
        </table>
      </section>

      {/* Section: what we can't confirm, folded */}
      <details className="fold-row">
        <summary>What we can't confirm yet</summary>
        <p>Availability, bathrooms, heating, commute times, and whether a city record matches this exact unit.</p>
      </details>

      {/* Section: next steps */}
      <div className="page-actions">
        <button className="btn btn-primary" onClick={() => context.navigate("landlords")}>
          Check a building →
        </button>
        <button className="btn btn-secondary" onClick={() => context.navigate("explore")}>
          Back to homes
        </button>
      </div>
    </main>
  );
}
