import type { ButtonHTMLAttributes, ReactNode } from "react";
import { money, type Home } from "../data/demo";

/** Syntax: Props extend normal button attributes; `...props` passes them through.
 * Logic: one button supports lime, outline and text styles without copied markup.
 * Connection: every screen uses the same keyboard/disabled behavior. */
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
    <button type="button" className={`button ${kind} ${className}`} {...props}>
      {children}
    </button>
  );
}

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
      <p className="mono muted heading-meta">
        {meta ?? "ILLUSTRATIVE / MOCK DATA"}
      </p>
    </header>
  );
}

/** Syntax: a union limits status to three known strings.
 * Logic: words accompany color so evidence states remain readable without color.
 * Connection: shared by map, property and decision screens. */
export function EvidenceRow({
  label,
  status,
}: {
  label: string;
  status: "SUPPORTED" | "NEEDS VERIFICATION" | "UNKNOWN" | "ESTIMATED";
}) {
  return (
    <div className="evidence-row">
      <span>{label}</span>
      <span
        className={`mono status ${status === "SUPPORTED" ? "supported" : status === "NEEDS VERIFICATION" ? "verify" : "muted"}`}
      >
        {status === "SUPPORTED" && <i aria-hidden="true" />}
        {status}
      </span>
    </div>
  );
}

export function EvidenceGroups({
  home,
  compact = false,
}: {
  home: Home;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "evidence-groups compact" : "evidence-groups"}>
      <section>
        <h2 className="mono">WHAT WE KNOW</h2>
        <EvidenceRow label="BUILDING RECORDS" status="SUPPORTED" />
        <EvidenceRow label="NEIGHBORHOOD CONTEXT" status="SUPPORTED" />
        {!compact && <EvidenceRow label="COMMUTE TO BU" status="ESTIMATED" />}
      </section>
      <section>
        <h2 className="mono">WHAT TO CHECK</h2>
        <EvidenceRow label="PROPERTY CONDITION" status="NEEDS VERIFICATION" />
        <EvidenceRow label="LANDLORD / MANAGEMENT INFO" status="UNKNOWN" />
        <p className="mono muted source-meta">
          SOURCE / FICTIONAL SAMPLE
          <br />
          UPDATED / MOCK · EVIDENCE ID / RIAI-BOS-{home.id}
        </p>
      </section>
    </div>
  );
}

export function PropertyVisual() {
  return (
    <div
      className="property-visual"
      role="img"
      aria-label="Abstract building illustration, not a listing photo"
    >
      <p className="mono">PROPERTY VISUAL / ILLUSTRATIVE</p>
      <div className="building-planes">
        <i />
        <i />
        <i />
      </div>
      <p className="mono">NOT A VERIFIED LISTING IMAGE</p>
    </div>
  );
}

export function HomeFacts({ home }: { home: Home }) {
  return (
    <>
      <div className="price-line">
        <strong>{money(home.rent)}</strong>
        <span className="mono muted">/ MONTH</span>
      </div>
      <p className="bed-line">
        <span>{home.beds} BED</span>
        <span>{home.baths} BATH</span>
      </p>
      <h3 className="commute">{home.commute} MIN → BU</h3>
      <p className="mono muted">
        {home.transit.toUpperCase()} / SAMPLE ESTIMATE
      </p>
    </>
  );
}
