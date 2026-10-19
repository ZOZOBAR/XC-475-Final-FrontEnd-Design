import type { ReactNode } from "react";
import type { Home } from "../data/demo";
import { publicAsset } from "../data/assets";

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
// Syntax: one lookup chooses supplied imagery. Logic: photos are illustrative.
// Connection: listing, property, compare and decision slots reuse one component.
export function HomePhoto({
  home,
  caption = false,
}: {
  home?: Home;
  caption?: boolean;
}) {
  const image =
    !home || ["024", "021", "026"].includes(home.id)
      ? "f1532.png"
      : "c59fd.png";
  return (
    <figure className="home-photo">
      <img
        src={publicAsset("civue/" + image)}
        alt="Illustrative Boston brownstone; not a verified listing photo"
      />
      {caption && (
        <figcaption className="glass">
          <span className="mono">
            Illustrative photo · not a verified listing
          </span>
          <strong>Explore the place. Verify the facts.</strong>
        </figcaption>
      )}
    </figure>
  );
}
