import type { ReactNode } from "react";
import type { Home } from "../data/demo";
import { publicAsset } from "../data/assets";
import photos from "../data/photos.json";

/** Syntax: typed props let each screen reuse these small building blocks.
 * Logic: Figma hierarchy stays consistent; no duplicated layout rules.
 * Connection: styles live in App.css, facts in the shared data adapter. */
export function Heading({
  title,
  subtitle,
}: {
  title: string;
  subtitle: ReactNode;
}) {
  return (
    <header className="civue-heading">
      <h1 tabIndex={-1}>{title}</h1>
      <p>{subtitle}</p>
    </header>
  );
}
/**
 * @summary A bento-grid card: a `<section>` with an optional h2 title around any content.
 * Syntax: `className = ""` is a default prop; `{title && <h2>}` renders the heading only if given.
 * Logic: adds the shared "bento" class plus any caller class so grids size cards from CSS.
 * Connection: used throughout src/screens.tsx (Property, Compare, Decision...); styled in App.css.
 */
export function Bento({
  children,
  className = "",
  title,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <section className={"bento " + className}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
/**
 * @summary Small evidence badge with a tone symbol (● supported, ! verify, ~ estimated, ? unknown).
 * Syntax: the `tone` prop is a string-literal union with default "supported"; nested ternaries
 *   choose the leading symbol.
 * Logic: the symbol plus text means the trust level never relies on colour alone.
 * Connection: used in src/screens.tsx; `.evidence-badge` styles live in App.css and feedback.css.
 */
export function Status({
  children,
  tone = "supported",
}: {
  children: ReactNode;
  tone?: "supported" | "verify" | "unknown" | "estimated";
}) {
  return (
    <span className={"evidence-badge " + tone}>
      {tone === "supported"
        ? "● "
        : tone === "verify"
          ? "! "
          : tone === "estimated"
            ? "~ "
            : "? "}
      {children}
    </span>
  );
}
// Syntax: the catalog stores location, date, author and license once.
// Logic: real neighborhood photos illustrate fictional homes; labels stay visible.
// Connection: all photo slots share this catalog and the footer's full credits.
export function HomePhoto({
  home,
  caption = false,
}: {
  home?: Home;
  caption?: boolean;
}) {
  const image = photoForArea(home?.area ?? "Allston", home?.id === "021");
  return (
    <figure className="home-photo">
      <img
        src={publicAsset(image.file)}
        alt={image.location + " · demo image, not this sample listing"}
        decoding="async"
      />
      <figcaption
        className={caption ? "glass" : "photo-label"}
        title={image.author + " · " + image.license}
      >
        {/*
          Syntax: the `caption` prop picks the long form (Property hero) or the short chip.
          Logic (clean demo, 2026-11-16): thumbnails carry one short chip, "Not this listing ·
            area photo". The part that matters comes first because a narrow thumbnail cuts the
            end off. Place and year stay on the Property hero; author and licence stay in the
            tooltip and the footer credits.
          Connection: photo catalogue src/data/photos.json; .photo-label in src/styles/layout.css.
        */}
        {caption ? (
          <>
            <span>
              {home?.listing ? "Neighborhood image" : "Demo image"} ·{" "}
              {image.location} · {image.date.slice(0, 4)}
            </span>
            <strong>Neighborhood photo, not this sample listing.</strong>
          </>
        ) : (
          <span>
            Not this listing · {home?.listing ? "area photo" : "demo photo"}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

const photoForArea = (area: string, alternate = false) =>
  photos.find(
    (photo) =>
      photo.id ===
      (area === "Brookline"
        ? "brookline"
        : area === "Fenway"
          ? "fenway"
          : area === "Brighton"
            ? "brighton"
            : alternate
              ? "allston-street"
              : "allston-homes"),
  ) ?? photos[0];

/**
 * @summary Illustrative photo for an area, captioned as a demo image with place and year.
 * Syntax: photoForArea() (above) picks the catalog entry from src/data/photos.json; publicAsset()
 *   prefixes the deployed base path.
 * Logic: one photo per pilot area (Allston by default); the caption keeps it clearly illustrative.
 * Connection: rendered by AreaPersonality.tsx (and imported by screens.tsx); credits in the footer.
 */
export function NeighborhoodPhoto({ area }: { area: string }) {
  const photo = photoForArea(area);
  return (
    <figure className="neighborhood-photo">
      <img
        src={publicAsset(photo.file)}
        alt={photo.location + " · illustrative neighborhood photo"}
        decoding="async"
      />
      <figcaption>
        Demo image · {photo.location} · {photo.date.slice(0, 4)}
      </figcaption>
    </figure>
  );
}
