import { safeHttpUrl } from "../data/safe";
import { LandlordPlot } from "./LandlordPlot";

/** Syntax: a small adapter accepts the existing area chart contract.
 * Logic: one implementation supplies Chart / Numbers, accessible values and source.
 * Connection: older area snapshots and Pitchfest now share the same visual control. */
export function EvidenceChart({
  title,
  rows,
  note,
  source,
  unit = "records",
}: {
  title: string;
  rows: { label: string; value: number }[];
  note: string;
  source: string;
  color?: string;
  unit?: string;
}) {
  return (
    <div className="landlord-lab">
      {rows.length ? (
        <LandlordPlot
          title={title}
          rows={rows}
          note={note}
          source={source}
          unit={unit}
        />
      ) : (
        <section className="bento">
          <h2>{title}</h2>
          <p>
            No matched data in this snapshot. This is an unknown, not a zero.
          </p>
          <p className="small muted">{note}</p>
          <a href={safeHttpUrl(source)} target="_blank" rel="noopener noreferrer">
            Source ↗
          </a>
        </section>
      )}
    </div>
  );
}
