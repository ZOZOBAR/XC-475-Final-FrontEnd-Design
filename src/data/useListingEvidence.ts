import { useEffect, useState } from "react";
import type { Home } from "./demo";
import { evidenceFor, loadAreaEvidence, type ListingEvidence } from "./listingEvidence";
import { isdFor, loadIsdViolations, type IsdViolations } from "./isdViolations";

/**
 * @summary The fullest evidence available for one home: the area file once it has loaded,
 *   otherwise the slim copy already attached to the home, otherwise undefined.
 * Syntax: a React hook; state holds the id the full copy belongs to, and the effect's `active`
 *   flag stops a late reply from updating a page that has moved to another home.
 * Logic: cards carry slim evidence. Opening a home fetches its neighbourhood's full file once
 *   (building detail, routed walk and bike minutes, safety context) and falls back silently to
 *   the slim copy if that download fails; sample homes have no evidence at all.
 * Connection: PropertyPage and WalkCircle; loadAreaEvidence() in src/data/listingEvidence.ts;
 *   files in public/evidence/ written by scripts/refresh-listing-evidence.mjs. The same logic
 *   used to live inside ListingEvidenceSection (src/components/ListingEvidence.tsx).
 */
export function useFullEvidence(home: Home): ListingEvidence | undefined {
  const [full, setFull] = useState<ListingEvidence | undefined>(undefined);
  useEffect(() => {
    let active = true;
    if (!home.listing) return;
    loadAreaEvidence(home.area)
      .then(() => {
        if (active) setFull(evidenceFor(home.id));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [home.id, home.area, home.listing]);
  return full?.listingId === home.id ? full : home.evidence;
}

/**
 * @summary The City's open/closed building-code violation record for a matched building.
 * Syntax: a React hook returning `undefined` until public/buildings/violations.json has loaded;
 *   the result is stored with its parcel id so a stale answer is never shown for another building.
 * Logic: only a listing with a verified building is looked up, by parcel id. A building with no
 *   row comes back as 0 open / 0 closed ("No records found"), which is different from the file
 *   failing to load (undefined, the row is not drawn).
 * Connection: PropertyPage "Building records" card; src/data/isdViolations.ts.
 */
export function useIsdViolations(ev: ListingEvidence | undefined): IsdViolations | undefined {
  const parcelId = ev?.parcel.match === "verified" ? ev.parcel.parcelId : null;
  const [found, setFound] = useState<{ id: string; isd: IsdViolations | undefined } | null>(null);
  useEffect(() => {
    let active = true;
    if (!parcelId) return;
    loadIsdViolations()
      .then(() => {
        if (active) setFound({ id: parcelId, isd: isdFor(parcelId) });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [parcelId]);
  return found && found.id === parcelId ? found.isd : undefined;
}
