import { NeighborhoodForYou } from "./components/NeighborhoodForYou";
import { NeighborhoodBackend } from "./components/NeighborhoodBackend";
import { useState } from "react";
import type { DemoContext } from "./screens";
import {
  areaProfile,
  areaProfiles,
  evidence,
  historicalArea,
  requestMix,
  sourceDate,
} from "./data/evidence";
import { Button, PageHeading } from "./components/UI";
import { EvidenceChart } from "./components/EvidenceChart";
import { NeighborhoodEvidence } from "./components/NeighborhoodEvidence";
import { Segmented } from "./components/Segmented";
import { LandlordLab } from "./LandlordLab";

// Syntax: delegate one route. Logic: the lab owns its public-data scope.
// Connection: renter selections are not silently joined to a public record.
export function Landlords({ home }: DemoContext) {
  return <LandlordLab initialArea={home.area} />;
}

/** Syntax: state selects a profile; lookups keep demo style and real data apart.
 * Logic: personalization is a labeled hypothesis, never inferred from race/crime.
 * Connection: area selection can refine the shared mock-home map preferences. */
export function Neighborhoods({
  home,
  homes,
  preferences,
  setAreaFilter,
  navigate,
}: DemoContext) {
  const area = preferences.area === "All areas" ? home.area : preferences.area;
  const setArea = setAreaFilter;
  const [evidenceView, setEvidenceView] = useState("Everyday context");
  const profile = areaProfile(area);
  const historic = historicalArea(area);
  const zipRents = evidence.rents.rows.filter(
    (row) =>
      row.area === area || (area === "Fenway" && row.area.startsWith("Fenway")),
  );
  return (
    <main className={`page-content neighborhood-page theme-${profile.theme}`}>
      <PageHeading
        eyebrow="NEIGHBORHOODS / YOUR DAILY RHYTHM"
        title={area + ", through your lens."}
        subtitle={profile.vibe}
        meta=""
      />
      <div className="area-tabs" aria-label="Neighborhood selection">
        {areaProfiles.map((item) => (
          <button
            key={item.name}
            className={`theme-${item.theme}`}
            aria-pressed={area === item.name}
            onClick={() => {
              setArea(item.name);
              setAreaFilter(item.name);
            }}
          >
            <span className="area-swatch" />
            {item.name}
          </button>
        ))}
      </div>
      {/*
        Syntax: component order only; props unchanged.
        Logic: V2.1 reads Overview → Supporting context → Detailed evidence, so the dashboard with
          its status-labelled cards comes first and the editorial "for you" section follows.
        Connection: NeighborhoodBackend fetches the evaluation endpoint; NeighborhoodForYou is the
          illustrative lifestyle edit.
      */}
      <NeighborhoodBackend area={area} onAreaChange={setAreaFilter} />
      <NeighborhoodForYou
        key={"edit-" + area}
        area={area}
        preferences={preferences}
        homes={homes}
        onExplore={() => {
          setAreaFilter(area);
          navigate("explore");
        }}
      />
      <div className="area-routine-note">
        <strong>Before choosing this rhythm</strong>
        <p>{profile.caution}</p>
      </div>
      <div className="action-row area-actions">
        <Button
          onClick={() => {
            setAreaFilter(area);
            navigate("explore");
          }}
        >
          Explore sample homes here
        </Button>
        <Button kind="outline" onClick={() => navigate("landlords")}>
          View landlord evidence
        </Button>
      </div>
      {/*
        Syntax: a native <details> disclosure; its content is in the page but folded until opened.
        Logic (clean demo, 2026-11-16): the page now ends after the dashboard, the neighbourhood
          story and the two actions, as in Dashboard V2.1 (Figma 481:159). The older public-context
          card and the historical and rent-reference charts are still here, one click away, and
          nothing was deleted.
        Connection: styled as .more-evidence in src/styles/layout.css.
      */}
      <details className="more-evidence">
        <summary>More public evidence for {area}</summary>
        {area === "Brookline" && (
          <p className="coverage-note">
            Boston records stop at the city boundary.
          </p>
        )}
        <NeighborhoodEvidence key={area} area={area} />
      <Segmented
        label="Neighborhood data views"
        options={["Everyday context", "Historical records"]}
        value={evidenceView}
        onChange={setEvidenceView}
      />
      {evidenceView === "Historical records" &&
        (area === "Brookline" ? (
          <section className="coverage-note">
            <h2>Boston records stop at the city boundary.</h2>
            <p>
              Brookline needs its own municipal sources. No matched Boston data
              here means unknown, not problem-free.
            </p>
          </section>
        ) : (
          <div className="chart-grid">
            <EvidenceChart
              title={`${area} · historic source status`}
              rows={historic?.status ?? []}
              source={evidence.historical.sourceUrl}
              note={`Spring 2023 Spark snapshot; ${historic?.records ?? 0} deduplicated records across ${historic?.cases ?? 0} cases. Source neighborhood labels are not independently re-geocoded.`}
            />
            <EvidenceChart
              title={`${area} · 311 topics`}
              rows={requestMix(area)}
              source={evidence.requests311.sourceUrl}
              color="#496c7c"
              note={`Top five topics from the new 311 system only, captured ${sourceDate(evidence.capturedAt)}. All dates in that resource; legacy system not combined. These service requests are not landlord violations.`}
            />
          </div>
        ))}
      {evidenceView === "Everyday context" && (
        <EvidenceChart
          title="2023 two-bedroom rent reference"
          rows={zipRents.map((row) => ({
            label: `${row.zip} / ${row.area}`,
            value: row.twoBedroom,
          }))}
          source={evidence.rents.sourceUrl}
          color="#8a6447"
          unit="dollars / month"
          note="HUD Small Area Fair Market Rent reference, effective Oct 1, 2022, from Spark's CSV. Voucher benchmark by ZIP; not a current asking rent, live listing price or affordability guarantee."
        />
      )}
      </details>
    </main>
  );
}
