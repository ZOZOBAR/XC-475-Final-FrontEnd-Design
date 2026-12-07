import type { ButtonHTMLAttributes, ReactNode } from "react";
/** Syntax: extend native button props; spread forwards keyboard/disabled behavior.
 * Logic: one button has primary, outline and text variants; `nestq-interactive` adds the shared
 *   hover / pressed / focus-visible motion (src/styles/interactive.css, provisional values).
 * Connection: all screens inherit the CIVUE tokens in App.css. */
export function Button({
  children,
  kind = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: "primary" | "outline" | "text";
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={"button nestq-interactive " + kind + " " + className}
      {...props}
    >
      {children}
    </button>
  );
}
// Syntax: optional props add metadata. Logic: keep dates visible, not in a tooltip.
// Connection: the retained analysis pages share this compact heading.
export function PageHeading({
  eyebrow,
  title,
  meta,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  meta?: string;
  subtitle?: string;
}) {
  return (
    <header className="page-heading">
      <div>
        <p className="mono muted">{eyebrow}</p>
        <h1 tabIndex={-1}>{title}</h1>
        {subtitle && <p className="mono muted heading-subtitle">{subtitle}</p>}
      </div>
      {/* Syntax: `meta=""` hides the line; leaving it out keeps the default text.
          Logic: Neighborhoods passes "" (clean demo, 2026-11-16): the page footer already says the
            design is illustrative and the sources dated, so the header keeps to eyebrow, title, lead.
          Connection: src/evidenceScreens.tsx; Landlords still shows its snapshot date here. */}
      {meta !== "" && (
        <p className="mono muted heading-meta">
          {meta ?? "Illustrative design + dated public sources"}
        </p>
      )}
    </header>
  );
}
