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
import { LandlordLab } from "./LandlordLab";

// Syntax: delegate one route. Logic: scope this extension to Landlords.
// Connection: Neighborhoods below remains unchanged.
export function Landlords({ home }: DemoContext) {
  return <LandlordLab initialArea={home.area} />;
}

/** Syntax: state selects a profile; lookups keep demo style and real data apart.
 * Logic: personalization is a labeled hypothesis, never inferred from race/crime.
 * Connection: area selection can refine the shared mock-home map preferences. */
export function Neighborhoods({ home, setAreaFilter, navigate }: DemoContext) {
  const [area, setArea] = useState(home.area);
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
        title="A place that feels like your day."
      />
      <div className="area-tabs" aria-label="Neighborhood selection">
        {areaProfiles.map((item) => (
          <button
            key={item.name}
            className={`theme-${item.theme}`}
            aria-pressed={area === item.name}
            onClick={() => setArea(item.name)}
          >
            <span className="area-swatch" />
            {item.name}
          </button>
        ))}
      </div>
      <section className="area-hero">
        <div>
          <p className="mono">
            {area.toUpperCase()} / ILLUSTRATIVE PERSONALITY
          </p>
          <h2>{profile.title}</h2>
          <p>{profile.vibe}</p>
          <div className="tag-row">
            {profile.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
          <p className="small">
            Demo vibe to test, not a verified rating. These colors never mean
            safe/unsafe.
          </p>
        </div>
        <div className="day-route">
          <span className="mono">IMAGINE YOUR ROUTINE / DEMO</span>
          <p>{profile.routine}</p>
          <p className="small">
            No real café recommendation or routed journey is claimed.
          </p>
          <p>{profile.caution}</p>
        </div>
      </section>
      <div className="action-row area-actions">
        <Button
          onClick={() => {
            setAreaFilter(area);
            navigate("explore");
          }}
        >
          EXPLORE SAMPLE HOMES HERE →
        </Button>
        <Button kind="outline" onClick={() => navigate("landlords")}>
          VIEW LANDLORD EVIDENCE
        </Button>
      </div>
      {area === "Brookline" ? (
        <section className="coverage-note">
          <h2>BOSTON RECORDS STOP AT THE CITY BOUNDARY.</h2>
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
      )}
      <NeighborhoodEvidence key={area} area={area} />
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
    </main>
  );
}
