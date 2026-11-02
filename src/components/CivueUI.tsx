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
        <span>
          {home?.listing ? "Neighborhood image" : "Demo image"} ·{" "}
          {caption ? image.location : (home?.area ?? "Allston")} ·{" "}
          {image.date.slice(0, 4)}
        </span>
        {caption ? (
          <strong>Neighborhood photo, not this sample listing.</strong>
        ) : (
          <small>Not this listing · credits in footer</small>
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
