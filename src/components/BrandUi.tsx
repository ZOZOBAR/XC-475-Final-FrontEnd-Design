import type { ReactNode } from "react";

/**
 * @summary One Fluent 3D emoji picture (v4.1 brand: icons are always these, never text symbols).
 * Syntax: `name` is the file stem in public/design/emoji, e.g. "house" → house_3d.png;
 *   import.meta.env.BASE_URL keeps the path right on GitHub Pages and Vercel.
 * Logic: decorative by default (alt=""), so the text next to it carries the meaning. The inline
 *   size wins over page rules such as `.step-list img { width: 100% }` that would stretch it.
 * Connection: every v4.1 page (Explore, Compare, Shortlist, Property, Decision, Home, Map).
 *   Files and the MIT licence: public/design/emoji/README.md. Removing it breaks all icons.
 */
export function Emoji({ name, size = 24, label = "", className }: { name: string; size?: number; label?: string; className?: string }) {
  return (
    <img
      className={"nq-emoji" + (className ? " " + className : "")}
      src={import.meta.env.BASE_URL + "design/emoji/" + name + "_3d.png"}
      alt={label}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      loading="lazy"
      decoding="async"
    />
  );
}

/**
 * @summary The NestQ bird, the mark for every AI feature (Ved, Dec 8; brief 13).
 * Syntax: an <img> of Siyu's file as supplied (public/brand/nestq-bird.svg, viewBox 64 x 46);
 *   `size` is the width, the height keeps the drawing's own 64:46 shape. `alt=""` because it
 *   always sits beside words that say what the control is.
 * Logic: the same bird as the home banner and the save animation, never redrawn or recoloured,
 *   replacing the sparkle on the launcher, the Ask NestQ header, AI box headings, "Dig deeper"
 *   and the survey's AI reading.
 * Connection: src/AiHelper.tsx, src/components/AiBox.tsx, src/HomeStory.tsx; the same file as
 *   src/motion/BirdFlight.ts.
 */
export function NestqBird({ size = 24, className }: { size?: number; className?: string }) {
  const height = Math.round((size * 46) / 64);
  return (
    <img
      className={"nq-bird" + (className ? " " + className : "")}
      src={import.meta.env.BASE_URL + "brand/nestq-bird.svg"}
      alt=""
      width={size}
      height={height}
      style={{ width: size, height }}
      decoding="async"
    />
  );
}

/**
 * @summary Small print behind an ⓘ button (v4.1 rule: credits and caveats are never shown by default).
 * Syntax: a native <details>/<summary>, so it opens with a click, Enter or Space and needs no state.
 * Logic: the round ⓘ button sits next to the thing it explains; the note opens in a small white
 *   card below it. `align="end"` opens it towards the left when the button is near the right edge.
 * Connection: Explore toolbar, Home "What's real here", Landlords source, Compare. Styles §25.
 */
export function InfoTip({ label, children, align = "start" }: { label: string; children: ReactNode; align?: "start" | "end" }) {
  return (
    <details className={"info-tip info-tip-" + align}>
      <summary aria-label={label} title={label}>
        <span aria-hidden="true">i</span>
      </summary>
      <div className="info-tip-card" role="note">{children}</div>
    </details>
  );
}

/**
 * @summary The cream status card at the top of each v4.1 page: icon, one plain sentence, extras.
 * Syntax: `children` is optional content under the title (chips, a line, a button row);
 *   `action` is placed on the right on wide screens.
 * Logic: replaces "eyebrow + heading" quick-take blocks, so every page opens the same way.
 * Connection: Explore (via ServiceSummary), Compare, Shortlist, Decision. Styles §25.
 */
export function StatusCard({ icon, title, children, action, label }: { icon: string; title: ReactNode; children?: ReactNode; action?: ReactNode; label?: string }) {
  return (
    <section className="nq-status" aria-label={label}>
      <Emoji name={icon} size={40} />
      <div className="nq-status-body">
        <h2>{title}</h2>
        {children}
      </div>
      {action && <div className="nq-status-action">{action}</div>}
    </section>
  );
}
