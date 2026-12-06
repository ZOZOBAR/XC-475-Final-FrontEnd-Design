import type { Home } from "../data/demo";
import { money, bedsLabel } from "../data/demo";
import type { DemoContext } from "../screens";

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
 * Logic: the whole card opens the home; the heart saves without opening it. Hovering selects the
 *   home so its map pin lights up. Nothing else is shown by default (details live on the home page).
 * Connection: ExplorePage and ShortlistPage. Styles: section 11 of src/styles/redesign.css.
 */
export function HomeCard({ home, context }: { home: Home; context: DemoContext }) {
  const saved = context.saved.includes(home.id);
  const posted = postedLabel(home);
  const open = () => {
    context.select(home.id);
    context.navigate("property");
  };
  return (
    <article
      className={"home-card" + (context.home.id === home.id ? " is-selected" : "")}
      data-home-id={home.id}
      onMouseEnter={() => context.select(home.id)}
    >
      <figure className="home-card-photo">
        <img src={areaPhoto(home.area)} alt="" loading="lazy" />
        <figcaption>Area photo</figcaption>
      </figure>
      <div className="home-card-body">
        <h3 className="home-card-price">
          {money(home.rent)} <span>/ mo</span>
        </h3>
        <p className="home-card-meta">
          {bedsLabel(home.beds)} · {home.area}
        </p>
        <p className="home-card-detail">
          {[home.transit, posted && "posted " + posted].filter(Boolean).join(" · ")}
        </p>
        <button className="text-link" onClick={open}>
          View details →
        </button>
      </div>
      <button
        className={"save-heart" + (saved ? " is-saved" : "")}
        aria-pressed={saved}
        aria-label={(saved ? "Remove " : "Save ") + home.title}
        onClick={() => context.toggleSave(home.id)}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
        </svg>
      </button>
    </article>
  );
}
