import type { Home } from "../data/demo";
import { money, bedsLabel } from "../data/demo";
import type { DemoContext } from "../screens";
import { SaveHeart } from "../components/SaveHeart";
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
  const address = matchedAddress(home.evidence);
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
        {/* Syntax: one meta line, then an optional chip. `fair` is HUD's fair-rent delta in percent.
            Logic (Dec 7, Siyu: one idea per line, nothing cut off): line = size · matched address
              (the area when there is no verified match; Explore already filters by area). The rent
              fact moved out of that line into a chip: blue + down arrow when under HUD fair rent,
              warm + up arrow when over; the arrow and words carry it, not colour alone.
            Connection: matchedAddress / fairRentText in src/data/evidenceText.ts; .rent-chip in
              src/styles/redesign.css; full HUD wording stays on the home page. */}
        <p className="home-card-meta">
          {bedsLabel(home.beds)} · {address ?? home.area}
        </p>
        {/* Syntax: one flex row (.home-card-row) holds the optional rent chip and the button.
            Logic (brief 14 §C, Dec 9): the chip and "View details" used to take a line each; side by
            side the card has three lines of text instead of four. The arrow is gone (".ux-profile":
            no arrows on button labels). Nothing else moved off the card; the rest is on Property.
            Connection: .home-card-row in src/styles/redesign-pages.css; fairRentText in evidenceText.ts. */}
        <div className="home-card-row">
          {fair !== null && fair !== undefined && (
            <p className={"rent-chip " + (fair < 0 ? "is-under" : fair > 0 ? "is-over" : "")} title={fairRentText(fair)}>
              {fair < 0 ? "↓ " + Math.abs(fair) + "% under fair rent" : fair > 0 ? "↑ " + fair + "% over fair rent" : "At fair rent"}
            </p>
          )}
          <button className="text-link" onClick={open}>
            View details
          </button>
        </div>
      </div>
      {/* Syntax: SaveHeart (src/components/SaveHeart.tsx) is the heart button plus its tooltip;
          `heart` is the button element. Logic (Dhruv, Dec 7): saving sends the NestQ bird from
          this heart to Shortlist in the nav; removing a home starts no flight. Brief 14 §B1: the
          tooltip says "Add to Shortlist" / "Saved to Shortlist". Connection: src/motion/BirdFlight.ts. */}
      <SaveHeart
        saved={saved}
        title={home.title}
        onToggle={(heart) => {
          if (!saved) flyBirdToShortlist(heart);
          context.toggleSave(home.id);
        }}
      />
    </article>
  );
}
