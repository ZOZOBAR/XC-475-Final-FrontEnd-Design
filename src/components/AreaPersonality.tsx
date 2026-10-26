import { areaProfile } from "../data/evidence";
import { NeighborhoodPhoto } from "./CivueUI";

/** Syntax: data supplies the theme class, copy and photo selection.
 * Logic: personality is a design hypothesis, not a rating of residents or risk.
 * Connection: shared across Explore and the neighborhood profile. */
export function AreaPersonality({
  area,
  compact = false,
}: {
  area: string;
  compact?: boolean;
}) {
  const profile = areaProfile(area);
  return (
    <section
      className={`area-personality theme-${profile.theme} ${compact ? "compact" : ""}`}
      aria-label={area + " personality"}
    >
      <NeighborhoodPhoto area={area} />
      <div>
        <span className="mono">{area} / neighborhood feel</span>
        <h2>{profile.title}</h2>
        <p>{profile.vibe}</p>
        <p className="small">{profile.routine}</p>
        <small>
          Illustrative vibe and routine to test · color is not a safety rating.
        </small>
      </div>
    </section>
  );
}
