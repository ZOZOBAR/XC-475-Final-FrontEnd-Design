import type { Home } from "../data/demo";
import { money, bedsLabel } from "../data/demo";
import type { DemoContext } from "../screens";
import { Emoji } from "../components/BrandUi";
import { fairRentText, matchedAddress } from "../data/evidenceText";
import { flyBirdToShortlist } from "../motion/BirdFlight";

/**
 * @summary Area photo for a card. Photos show the neighborhood, never the listed unit.
 * Syntax: a lookup object with a fallback. Logic: one photo per area so the label stays honest.
 * Connection: HomeCard, ComparePage. Files are in public/civue/photos (credits page in footer).
 */
const areaPhotos: Record<string, string> = {
  Allston: "allston-homes.webp",
  Brighton: "brighton.webp",
  Fenway: "fenway.webp",
  Brookline: "brookline.webp",
};
// eslint-disable-next-line react-refresh/only-export-components -- shared with ComparePage
export const areaPhoto = (area: string) =>
  import.meta.env.BASE_URL + "civue/photos/" + (areaPhotos[area] ?? "allston-street.webp");
/**
 * @summary Alt text for the card photo that never names the wrong area.
 * Syntax: a lookup in `areaPhotos` picks one of two sentences.
 * Logic: Back Bay and Mission Hill have no photo yet (Siyu to supply), so they show the general
 *   Boston street fallback; the alt text then says so instead of calling it a photo of that area.
 * Connection: HomeCard, PropertyPage, ComparePage, DecisionPage image alt text.
 */
// eslint-disable-next-line react-refresh/only-export-components -- shared with the other pages
export const areaPhotoAlt = (area: string) =>
  areaPhotos[area]
    ? "Area photo of " + area + ", not this unit"
    : "Boston street photo. No photo of " + area + " yet; not this unit";

/** Syntax: formats "posted Sept 2026" from an ISO date. Logic: month and year are enough for a
 * dated sample. Connection: HomeCard detail line, ComparePage "Posted" row. */
// eslint-disable-next-line react-refresh/only-export-components -- shared with ComparePage
export const postedLabel = (home: Home) => {
  const raw = home.listing?.postedAt;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
};

/**
 * @summary One home in a list (Figma component "Home card", node 675:220).
 * Syntax: an <article> with a photo, a heading for the price, one detail line and two actions.
 * Logic: price, size and area, one link, and a Fluent heart that saves without opening the home.
 *   Hovering selects the home so its map pin lights up. Transit and posted date moved to the home
 *   page (v4.1, Dec 6: less on each card).
 * Connection: ExplorePage and ShortlistPage. Styles: section 11 of src/styles/redesign.css.
 */
export function HomeCard({ home, context }: { home: Home; context: DemoContext }) {
  const saved = context.saved.includes(home.id);
  const open = () => {
    context.select(home.id);
    context.navigate("property");
  };
  const fair = home.evidence?.fairRent.deltaPct;
  const building = [matchedAddress(home.evidence), fair === null || fair === undefined ? null : fairRentText(fair)]
    .filter(Boolean)
    .join(" · ");
  return (
    <article
      className={"home-card" + (context.home.id === home.id ? " is-selected" : "")}
      data-home-id={home.id}
      onMouseEnter={() => context.select(home.id)}
    >
      {/* Syntax: alt text names the photo. Logic: "area photo, not the unit" moved into the page's ⓘ
          note (v4.1: no small print by default); screen readers still hear it here. */}
      <figure className="home-card-photo">
        <img src={areaPhoto(home.area)} alt={areaPhotoAlt(home.area)} loading="lazy" />
      </figure>
      <div className="home-card-body">
        <h3 className="home-card-price">
          {money(home.rent)} <span>/ mo</span>
        </h3>
        <p className="home-card-meta">
          {bedsLabel(home.beds)} · {home.area}
        </p>
        {/* Syntax: `filter(Boolean).join` builds one line from the parts that exist; the line is
            rendered only when there is something to say.
            Logic: the building this ad was matched to (City record address, verified matches only)
            and the rent against HUD's fair rent for the ZIP and bedroom count. Scores and flags stay
            on the home's page: v4 cards carry one line of facts, no chips.
            Connection: home.evidence from attachEvidence() (src/data/demo.ts); wording in
            src/data/evidenceText.ts; data from scripts/refresh-listing-evidence.mjs. */}
        {building && <p className="home-card-meta">{building}</p>}
        <button className="text-link" onClick={open}>
          View details →
        </button>
      </div>
      <button
        className={"save-heart" + (saved ? " is-saved" : "")}
        aria-pressed={saved}
        aria-label={(saved ? "Remove " : "Save ") + home.title}
        /* Syntax: data-bird tells ClickSpark to skip this button; e.currentTarget is the heart.
           Logic (Dhruv, Dec 7): saving sends the NestQ bird from this heart to Shortlist in the
           nav; removing a home starts no flight. Connection: src/motion/BirdFlight.ts. */
        data-bird=""
        onClick={(e) => {
          if (!saved) flyBirdToShortlist(e.currentTarget);
          context.toggleSave(home.id);
        }}
      >
        {/* Syntax: Fluent 3D hearts. Logic: white = not saved, red = saved (v4.1 icon rule). */}
        <Emoji name={saved ? "red_heart" : "white_heart"} size={26} />
      </button>
    </article>
  );
}
