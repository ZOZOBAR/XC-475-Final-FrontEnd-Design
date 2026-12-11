import { useEffect, useRef, useState } from "react";
import { safeHttpUrl } from "../data/safe";
import { DAYS, DAY_NAMES, KINDS, bostonNow, dayText, hoursText, openNow, straightLineM, type Place } from "./placesData";

/**
 * @summary The place card: what one shop, restaurant, bar or hotel is, where, when it is open,
 *   and where each of those facts came from (brief 18 §4c). The roof card's simpler sibling.
 * Syntax: a React component with no state of its own; every string from data is rendered as
 *   text (React escapes it), never as HTML; every link goes through `safeHttpUrl`.
 * Logic: shows only what the stored record holds. A fact is followed by its source and date:
 *   OpenStreetMap, or the web page whose cited passage supports it. "Open now" is worked out
 *   from the stored week only when the week is complete, and is labelled as a reading of those
 *   hours. A card whose text was written by AI says exactly "Written by AI from web sources on
 *   <date>. Check before you go." and lists the pages in the chat's "Found on the web · site ·
 *   date" style (same list class as HelperChat.tsx). Nothing found: only OpenStreetMap's facts,
 *   and the card says the rest is not known. A place that looks closed, or that could not be
 *   confirmed, says so at the top. No ratings, no review text, anywhere.
 * Connection: Places.tsx renders one card for the selected place; data from
 *   public/places/<area>.json (scripts/prewrite-places.mjs); styles in places.css.
 */
export type FromHere = { label: string; anchor: [number, number] };
type Props = { place: Place; osmRetrievedAt: string; fromHere: FromHere | null; onClose: () => void };

const KIND_LABEL: Record<string, string> = { food: "Food", coffee: "Café", bar: "Bar", shop: "Shop", groceries: "Groceries", pharmacy: "Pharmacy", hotel: "Hotel", culture: "Venue" };

export function PlaceCard({ place, osmRetrievedAt, fromHere, onClose }: Props) {
  const box = useRef<HTMLElement | null>(null);
  /* Syntax: effect on mount (the parent gives each place its own `key`). Logic: move keyboard
     focus into the card so Esc, Tab and screen readers start there. */
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);

  const { facts } = place;
  const colour = KINDS.find((k) => k.id === place.kind)?.colour ?? "#555";
  const week = facts.hours?.week;
  // Syntax: a lazy initial state. Logic: the clock is read once when the card opens (reading it
  // while rendering would make the component impure); a card is open for seconds, not hours.
  const [opened] = useState(() => new Date());
  const now = openNow(week, opened);
  const today = bostonNow(opened).day;
  const metres = fromHere ? straightLineM(fromHere.anchor, [place.lng, place.lat]) : null;
  const website = safeHttpUrl(place.website);

  /** Syntax: a small inline component. Logic: names where one fact came from, with its date:
   *  OpenStreetMap and the day we fetched it, or the web page (linked) and its own date when the
   *  search gave one, else the day it was read. */
  const from = (source: string | undefined) => {
    if (!source) return null;
    if (source === "osm") return <span className="nxp-from">OpenStreetMap · fetched {dayText(osmRetrievedAt)}</span>;
    const page = place.sources.find((s) => s.url === source);
    if (!page) return <span className="nxp-from">Found on the web</span>;
    return (
      <span className="nxp-from">
        <a href={safeHttpUrl(page.url)} target="_blank" rel="noopener noreferrer" title={page.title}>
          {page.site}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>{" "}
        · {page.pageDate ? dayText(page.pageDate) : "read " + dayText(page.retrieved)}
      </span>
    );
  };

  return (
    <section
      ref={box}
      className="nxp-card"
      role="dialog"
      aria-label={place.name + ", place card"}
      tabIndex={-1}
      data-status={place.status}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <header className="nx-card-head nxp-head">
        <span className="nxp-badge" style={{ background: colour }} aria-hidden="true" />
        <div>
          <h3>{place.name}</h3>
          <p className="supporting-text">
            {[facts.kind?.text ?? KIND_LABEL[place.kind], facts.price?.text].filter(Boolean).join(" · ")}
            {facts.kind && <> {from(facts.kind.source)}</>}
          </p>
        </div>
        <button type="button" className="nx-card-close nestq-interactive" aria-label="Close place card" onClick={onClose}>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
        </button>
      </header>

      <div className="nxp-body">
        {/* Syntax: one line per status that needs saying. Logic: closed and unconfirmed are said
            first and in words, never by colour alone. Connection: status from checkPlace(). */}
        {place.status === "closed" && <p className="nxp-flag">A web page says this place has permanently closed. It is still on OpenStreetMap, so check before you go.</p>}
        {place.status === "unconfirmed" && <p className="nxp-flag">We could not confirm this place on the web. It is on OpenStreetMap; it may have moved, closed or changed its name.</p>}

        <dl className="nxp-facts">
          <div>
            <dt>Address</dt>
            <dd>
              {facts.address ? (
                <>
                  {facts.address.text.replace(/;/g, ", ")} {from(facts.address.source)}
                </>
              ) : (
                "Not known"
              )}
            </dd>
          </div>
          <div>
            <dt>Opening hours</dt>
            <dd>
              {place.status === "closed" ? (
                "Not shown: the place is reported closed"
              ) : week ? (
                <>
                  {now && (
                    <p className="nxp-now" data-open={now.open}>
                      <strong>{now.open ? "Open now" : "Closed now"}</strong>
                      {now.open && now.until ? ` until ${now.until}` : ""}, going by these hours
                    </p>
                  )}
                  <table className="nxp-week">
                    <tbody>
                      {DAYS.map((d) => (
                        <tr key={d} data-today={d === today}>
                          <th scope="row">
                            {DAY_NAMES[d]}
                            {d === today && <span className="sr-only"> (today)</span>}
                          </th>
                          <td>{hoursText(week[d])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {from(facts.hours?.source)}
                </>
              ) : facts.hours?.text ? (
                <>
                  As written on OpenStreetMap: {facts.hours.text} {from(facts.hours.source)}
                </>
              ) : (
                "Not known"
              )}
            </dd>
          </div>
        </dl>

        {place.description ? <p className="nxp-text">{place.description}</p> : <p className="nxp-text nxp-unknown">{place.written ? "Nothing more was found on the web that passed our checks. The rest is not known." : "Only what OpenStreetMap has is shown. The rest is not known yet."}</p>}

        {/* Syntax: shown only when a building's card was open before this one. Logic: the
            distance is the straight line between the two points, and says so, like the rest of
            the site; no walking time is guessed from it. Connection: Places.tsx remembers the building. */}
        {fromHere && metres !== null && (
          <p className="nxp-here">
            From {fromHere.label}: about {metres < 1000 ? Math.round(metres / 10) * 10 + " m" : (metres / 1000).toFixed(1) + " km"} in a straight line. The walk is longer.
          </p>
        )}

        {(website || place.phone) && (
          <p className="nxp-links">
            {website && (
              <a href={website} target="_blank" rel="noopener noreferrer">
                Visit website<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
            {place.phone && <span>{place.phone}</span>}
            <span className="nxp-from">OpenStreetMap</span>
          </p>
        )}

        <footer className="nxp-foot">
          {/* Syntax: `Object.values(place.facts).some(...)` is true when a shown fact rests on a web page
              (its source is a page address, not "osm"); a nested `? :` picks one of three lines.
              Logic: "Written by AI" is said only when the card shows AI text or a fact from the web.
              A place that was searched with nothing kept (120 of the 1,454 written cards, Dec 11)
              used to carry the same label over OpenStreetMap facts alone; it now says what happened.
              Connection: `written`, `description` and `facts` come from public/places/<area>.json
              (scripts/prewrite-places.mjs); the "Searched the web · no page used" row below stays. */}
          <p className="nxp-ai">
            {place.written && (place.description || Object.values(place.facts).some((fact) => fact.source !== "osm"))
              ? `Written by AI from web sources on ${dayText(place.written)}. Check before you go.`
              : place.written
                ? `AI searched the web on ${dayText(place.written)} and nothing passed the checks, so this card is from OpenStreetMap only. Check before you go.`
                : "From OpenStreetMap only; no AI text for this place yet. Check before you go."}
          </p>
          <ul className="helper-chat-web" aria-label="Sources">
            {place.sources.map((s) => (
              <li key={s.url}>
                Found on the web ·{" "}
                <a href={safeHttpUrl(s.url)} target="_blank" rel="noopener noreferrer" title={s.title}>
                  {s.site}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>{" "}
                · {dayText(s.pageDate)}
              </li>
            ))}
            {place.written && place.sources.length === 0 && <li>Searched the web · no page used</li>}
            <li>
              Place and map point ·{" "}
              <a href={safeHttpUrl("https://www.openstreetmap.org/" + place.osm)} target="_blank" rel="noopener noreferrer">
                OpenStreetMap<span className="sr-only"> (opens in a new tab)</span>
              </a>{" "}
              · © OpenStreetMap contributors, ODbL · {dayText(osmRetrievedAt)}
            </li>
          </ul>
        </footer>
      </div>
    </section>
  );
}
