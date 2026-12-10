import { useEffect, useRef, useState } from "react";
import type { Home } from "../data/demo";
import { money, bedsLabel } from "../data/demo";
import { areaProfile } from "../data/evidence";
import type { DemoContext } from "../screens";
import { areaPhoto, areaPhotoAlt, postedLabel } from "./HomeCard";
import { Emoji, StatusCard } from "../components/BrandUi";
import { fairRentText, matchedAddress, statusPhraseFor } from "../data/evidenceText";
import { ScoreProfileCard } from "../components/HomeCharts";
import { PageAiBox } from "../components/PageAiBox";
import { comparePoints } from "../data/boxRules";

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
  /* Syntax: a ref on the first home photo and a ResizeObserver that reads its height.
     Logic (Dec 7, Siyu): the summary box on the left matches the photos' top and bottom edges
       instead of running down to the names; the photo height changes with the window, so it is read.
     Connection: .compare-summary-box in redesign-pages.css; hooks sit above the early return. */
  const photoRef = useRef<HTMLImageElement | null>(null);
  const [photoH, setPhotoH] = useState<number | null>(null);
  useEffect(() => {
    const el = photoRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPhotoH(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, [chosen.length]);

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
    /* Syntax: each `value` returns a string; `??` and ternaries pick the fallback wording.
       Logic (brief 11): three rows read Dhruv's per-listing evidence. "Getting around" is the
       nearest T stop with its routed walk (the old placeholder when there is none). "Against fair
       rent" is the asking rent vs HUD's fair rent for the ZIP and bedroom count. "Building" is the
       City-record address of a verified match. A missing value shows one of the five shared status
       phrases, never a guess; none of these rows marks a "better" home.
       Connection: h.evidence from attachEvidence() (src/data/demo.ts); src/data/evidenceText.ts. */
    {
      label: "Getting around",
      icon: "metro",
      value: (h) => {
        const t = h.evidence?.nearby.tStop;
        return t?.name ? t.name + (t.walkMin != null ? " · " + t.walkMin + " min walk" : "") : h.transit || "Route not verified";
      },
    },
    {
      label: "Against fair rent",
      icon: "bar_chart",
      value: (h) => {
        const f = h.evidence?.fairRent;
        return f && f.deltaPct !== null ? fairRentText(f.deltaPct) : h.listing ? statusPhraseFor(f?.state) : "Sample home";
      },
    },
    {
      label: "Building",
      icon: "office_building",
      value: (h) => matchedAddress(h.evidence) ?? (h.listing ? "Not verified" : "Sample home"),
    },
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
                <div className="compare-summary-box" style={photoH ? { minHeight: photoH } : undefined}>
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
                </div>
              </th>
              {chosen.map((h, i) => (
                <th key={h.id} scope="col">
                  <img ref={i === 0 ? photoRef : undefined} src={areaPhoto(h.area)} alt={areaPhotoAlt(h.area)} />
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

      {/* Section: one graph per home (Dhruv, Dec 7; kept as on nestq.org after the Dec 7 merge: Siyu chose the team's chart).
          Syntax: drawn when at least one compared home is a real listing with evidence; each card
          gets the other home so it can mark where it is ahead.
          Logic: the table above compares facts; these two cards compare the five 1-10 scores on
          one scale, one card per home, so each graph is that home's own. No total, no winner.
          Connection: ScoreProfileCard in src/components/HomeCharts.tsx. */}
      {chosen.some((h) => h.evidence) && (
        <section className="compare-charts" aria-labelledby="compare-charts-title">
          <h2 id="compare-charts-title" className="section-title">How each home scores</h2>
          <p className="supporting-text">One graph per home, on the same 1 to 10 scale.</p>
          <div className="home-charts">
            {chosen.map((h) => (
              <ScoreProfileCard key={h.id} home={h} other={chosen.find((x) => x !== h)} />
            ))}
          </div>
        </section>
      )}

      {/* Section: the Compare AI box (brief 13 PR 3; NEW SURFACE, needs Siyu).
          Syntax: drawn when at least two compared homes are real listings (sample homes have no
            records on the server). `key` re-creates the box when the set of homes changes.
          Logic: the homes weighed against each other, from their records, in the order chosen;
            personal when the visitor told NestQ anything. A fact one home lacks is called unknown
            for that home, not compared. Rules' points at once, Claude's when ready.
          Connection: PageAiBox.tsx; comparePoints() in src/data/boxRules.ts; server
            boxInputs() kind "compare" in backend/ai-boxes.mjs. */}
      {chosen.filter((h) => h.listing).length >= 2 && (
        <section className="content-section compare-ai" aria-label="How these homes compare">
          <PageAiBox
            key={chosen.filter((h) => h.listing).map((h) => h.id).join(",")}
            id="compare"
            title="How these homes compare"
            subject={{ kind: "compare", listingIds: chosen.filter((h) => h.listing).slice(0, 4).map((h) => h.id) }}
            rulesPoints={comparePoints(chosen.filter((h) => h.listing).slice(0, 4))}
            askLabel="Ask about these homes"
            placeholder="Which one is closer to the T?"
          />
        </section>
      )}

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
        <p>Availability, bathrooms, heating, transit times, and whether a city record is about this exact unit. Walk times are routed on foot. Fair rent is HUD's voucher benchmark, not a market median.</p>
      </details>

    </main>
  );
}
