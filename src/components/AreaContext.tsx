import {
  evidence,
  areaProfile,
  historicalArea,
  sourceDate,
  countLabel,
} from "../data/evidence";
import { Button } from "./UI";

/** Syntax: lookups find the selected area's profile and historical data separately.
 * Logic: an illustrative vibe never comes from a violation count or identity.
 * Connection: reusable context accompanies the fictional home without asserting a match. */
export function AreaContext({
  area,
  onExplore,
  onEvidence,
}: {
  area: string;
  onExplore: () => void;
  onEvidence: () => void;
}) {
  const profile = areaProfile(area);
  const records = historicalArea(area);
  return (
    <section className={`area-context theme-${profile.theme}`}>
      <p className="mono">{area.toUpperCase()} / PERSONALITY PREVIEW</p>
      <h2>{profile.title}</h2>
      <p>{profile.vibe}</p>
      <p className="small muted">
        Demo vibe to test with students, not a verified neighborhood rating.
      </p>
      <div className="area-context-stat">
        <strong>{records ? countLabel(records.records) : "—"}</strong>
        <span>
          {records
            ? `historical violation records · ${records.cases} cases`
            : "outside this Boston data coverage"}
        </span>
      </div>
      <p className="small muted">
        {records
          ? `Spring 2023 Spark snapshot, through ${sourceDate(evidence.historical.latest)}. Area context only; this fictional home is not linked to these records.`
          : profile.caution}
      </p>
      <div className="action-row">
        <Button kind="text" onClick={onExplore}>
          EXPLORE THIS AREA →
        </Button>
        <Button kind="text" onClick={onEvidence}>
          LANDLORD EVIDENCE →
        </Button>
      </div>
    </section>
  );
}
