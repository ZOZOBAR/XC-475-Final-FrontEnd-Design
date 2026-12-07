import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { Screen } from "./screens";
import { navFold } from "./motion/presets";
import brand from "./data/brand.json" with { type: "json" };

/**
 * @summary The floating-island top nav, moved out of App.tsx on Nov 30.
 * Syntax: a function component with its own useState/useRef; props come from App.
 * Logic: the nav's scroll state lives here so that hiding or showing it re-renders only this
 *   bar. When it lived in App, every change re-rendered the whole page (map included), which
 *   blocked the main thread and made the 0.5s morph jump straight to the end.
 * Connection: rendered once by src/App.tsx; styles in src/styles/redesign.css section 3.
 */
export function TopNav({
  screen,
  navigate,
  savedCount,
}: {
  screen: Screen;
  navigate: (next: Screen) => void;
  savedCount: number;
}) {
  /**
   * @summary Floating-island nav state: style (top / glass / solid) and whether it is hidden.
   * Syntax: one passive scroll listener inside useEffect, re-run when the screen changes; refs keep
   *   the scroll anchor between events without re-rendering.
   * Logic: Home starts transparent over the hero, turns to glass, then solid (unchanged). Once the
   *   reader is past the hero (other pages: past 120px), scrolling down hides the bar by sliding it
   *   up; any scroll up of 8px or more brings it back. Nothing else about the bar changes.
   * Connection: classes nav-top / nav-glass / nav-solid / nav-hidden / nav-open on .top-nav
   *   (src/styles/redesign.css, section 3). Figma: "10b · Navigation v4 — hide on scroll".
   */
  const [navMode, setNavMode] = useState<"top" | "glass" | "solid">("solid");
  const [menuOpen, setMenuOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const anchorY = useRef(0);
  const navRef = useRef<HTMLElement>(null);
  const modeRef = useRef(navMode);
  const fromRect = useRef<DOMRect | null>(null);
  const reduce = useReducedMotion();
  /**
   * @summary Changes the bar style and remembers its box first.
   * Syntax: modeRef mirrors navMode so the scroll handler can compare without re-rendering.
   * Logic: only on a real change (top → glass etc.), save the current box so the morph below can
   *   tween from the full-width transparent bar into the capsule instead of jumping.
   * Connection: called by the scroll effect; read by the useLayoutEffect morph.
   */
  const setMode = (next: "top" | "glass" | "solid") => {
    if (next === modeRef.current) return;
    modeRef.current = next;
    if (navRef.current && !fromRect.current) fromRect.current = navRef.current.getBoundingClientRect();
    setNavMode(next);
  };
  /**
   * @summary Morphs the bar between the full-width hero bar and the capsule (Home only).
   * Syntax: useLayoutEffect runs after React changes the class but before the browser paints;
   *   el.animate() is the browser's Web Animations API; with no `fill` it leaves no inline styles,
   *   so CSS owns the bar again the moment the 0.5s tween ends.
   * Logic: FLIP by hand. Read the old box (saved in fromRect before the class changed), read the
   *   new box, start the bar at the old values and tween to the new ones, then hand control back
   *   to CSS. Real sizes instead of a scale transform, so the links never squash.
   *   Skipped when the system asks for reduced motion.
   * Connection: fromRect is filled by setMode() above; .nav-top / .nav-glass in redesign.css §3.
   */
  useLayoutEffect(() => {
    const el = navRef.current;
    const from = fromRect.current;
    fromRect.current = null;
    if (!el || !from || reduce) return;
    const to = el.getBoundingClientRect();
    const box = (r: DOMRect) => ({
      left: r.left + "px",
      width: r.width + "px",
      height: r.height + "px",
      right: "auto",
      margin: "0",
      minHeight: "0",
      overflow: "hidden",
    });
    const run = el.animate([box(from), box(to)], {
      duration: navFold.duration! * 1000,
      easing: "cubic-bezier(0.65, 0, 0.35, 1)",
    });
    return () => run.cancel();
  }, [navMode, reduce]);
  /**
   * @summary Places the orange active-page underline under the current link.
   * Syntax: offsetLeft/offsetWidth are measured inside .nav-links (position: relative), so the
   *   value never depends on page scroll; the style is written straight to the span (no React state).
   * Logic: replaces Motion's shared layoutId, which re-measured the line against the page and
   *   made it fly across the screen when the page scrolled or the bar slid away and back.
   *   The first placement jumps; later moves (page change, bold label or badge changing the width)
   *   slide with the CSS transition. Hidden when no link is current (Home).
   * Connection: barRef/linksRef in the JSX below; .nav-underline in redesign.css section 3.
   */
  const linksRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const links = linksRef.current;
    const bar = barRef.current;
    if (!links || !bar) return;
    const place = (slide: boolean) => {
      const cur = links.querySelector<HTMLElement>(':scope > button[aria-current="page"]');
      if (!cur) {
        bar.style.opacity = "0";
        return;
      }
      if (!slide) bar.style.transition = "none";
      bar.style.transform = "translateX(" + (cur.offsetLeft + cur.offsetWidth / 2) + "px)";
      bar.style.opacity = "1";
      if (!slide) {
        void bar.offsetWidth;
        bar.style.transition = "";
      }
    };
    place(placed.current && !reduce);
    placed.current = true;
    const ro = new ResizeObserver(() => place(!reduce));
    ro.observe(links);
    return () => ro.disconnect();
  }, [screen, savedCount, reduce]);
  /* Syntax: state that remembers the last screen, compared during render (React's pattern for
     resetting state when a prop changes). Logic: a new page closes the phone menu and shows the
     bar. Connection: `screen` prop from App. */
  const [seenScreen, setSeenScreen] = useState(screen);
  if (seenScreen !== screen) {
    setSeenScreen(screen);
    setMenuOpen(false);
    setHidden(false);
  }
  useEffect(() => {
    anchorY.current = window.scrollY;
    const onScroll = () => {
      // Short pages: two guards stop the bar from hiding and popping straight back.
      // 1. y is clamped to the real scroll range, so the bounce at the bottom of the page
      //    (macOS / iOS rubber-band) does not read as a scroll up.
      // 2. A page with less than 400px to scroll never hides the bar; there is nothing to make room for.
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.min(Math.max(window.scrollY, 0), Math.max(max, 0));
      // Home: the bar may hide only once it has turned solid (past the hero). Other pages: past 120px.
      let zone = y > 120 && max > 400;
      if (screen === "landing") {
        const heroH =
          document.querySelector(".home-hero")?.getBoundingClientRect().height ?? 700;
        setMode(y < 80 ? "top" : y < heroH - 72 ? "glass" : "solid");
        zone = y >= heroH - 72 && max > 400;
      } else setMode("solid");
      if (!zone) {
        setHidden(false);
        anchorY.current = y;
      } else if (y - anchorY.current > 8) {
        setHidden(true);
        anchorY.current = y;
      } else if (anchorY.current - y > 8) {
        setHidden(false);
        anchorY.current = y;
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [screen]);
  /* Syntax: an effect that listens for a custom window event and removes the listener on unmount.
     Logic (Dec 7): saving a home sends the NestQ bird to the Shortlist link. If the bar has slid
     away while the reader scrolled, it comes back first so the bird has somewhere to land.
     Connection: flyBirdToShortlist() in src/motion/BirdFlight.ts dispatches "nestq-show-nav". */
  useEffect(() => {
    const show = () => setHidden(false);
    window.addEventListener("nestq-show-nav", show);
    return () => window.removeEventListener("nestq-show-nav", show);
  }, []);
  return (
    <>
    {/* Syntax: motion.nav with `layoutRoot`; onFocus bubbles up from any link inside.
        Logic: the hero morph is the useLayoutEffect above; `layoutRoot` keeps Motion
        measurements inside the fixed bar. The bar never hides while the phone menu is open, while a link has
        keyboard focus, or when the system asks for reduced motion.
        Connection: hidden state above; .nav-hidden in redesign.css section 3. */}
    <motion.nav
      ref={navRef}
      layoutRoot
      onFocus={() => setHidden(false)}
      className={
        "top-nav nav-" +
        navMode +
        (menuOpen ? " nav-open" : "") +
        (hidden && !menuOpen && !reduce ? " nav-hidden" : "")
      }
      aria-label="Main navigation"
    >
      <button
        className="wordmark"
        onClick={() => navigate("landing")}
        aria-label={brand.name + " home"}
      >
        {/* Syntax: import.meta.env.BASE_URL is Vite's site base ("/" locally, the repo path on Pages).
            Logic: Dec 6 (Dhruv's note): the nav shows the mark only, no "NestQ" text; alt="" because
              the button's aria-label already names it.
            Connection: file is public/brand/nestq-mark-nav.svg (light twigs for the brown bar); sized by
              .wordmark-mark in src/styles/redesign.css; tests/security.spec.ts still finds .wordmark. */}
        <img
          className="wordmark-mark"
          src={import.meta.env.BASE_URL + "brand/nestq-mark-nav.svg"}
          alt=""
        />
      </button>
      <div className="nav-links" ref={linksRef}>
        {/* Syntax: one plain span, moved with an inline transform by the useLayoutEffect above.
            Logic: lives inside .nav-links, so it can only slide left/right inside the bar.
            Connection: .nav-underline in src/styles/redesign.css section 3. */}
        <span className="nav-underline" ref={barRef} aria-hidden="true" />
        {(["explore", "shortlist", "compare"] as const).map((item) => (
          <button
            key={item}
            /* data-nav marks the Shortlist link as the landing spot of the save flight (BirdFlight.ts). */
            data-nav={item}
            aria-current={
              screen === item ||
              (item === "explore" && screen === "property") ||
              (item === "shortlist" && screen === "decision")
                ? "page"
                : undefined
            }
            onClick={() => navigate(item)}
          >
            {item[0].toUpperCase() + item.slice(1)}
            {item === "shortlist" && savedCount > 0 && (
              /* Syntax: key={savedCount} remounts the span when the number changes.
                 Logic: the remount replays the CSS pop, so a new save is noticed; aria-label reads
                 the number as a count. Connection: .saved-count in redesign.css section 3. */
              <span key={savedCount} className="saved-count" aria-label={savedCount + " saved"}>{savedCount}</span>
            )}
          </button>
        ))}
        <button
          aria-current={screen === "neighborhoods" ? "page" : undefined}
          onClick={() => navigate("neighborhoods")}
        >
          Neighborhoods
        </button>
        <button
          aria-current={screen === "landlords" ? "page" : undefined}
          onClick={() => navigate("landlords")}
        >
          Landlords
        </button>
      </div>
      <span className="nav-location">Boston, MA</span>
      {/* Syntax: a toggle button shown only on phones (src/styles/redesign.css). Logic: opens the links as a
          panel inside the island. Connection: menuOpen state above. */}
      <button
        className="nav-menu"
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
      >
        {menuOpen ? "✕" : "☰"}
      </button>
    </motion.nav>
    </>
  );
}
