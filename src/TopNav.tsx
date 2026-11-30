import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { Screen } from "./screens";
import { navFold, navUnderline } from "./motion/presets";
import brand from "./data/brand.json" with { type: "json" };

/**
 * @summary The floating-island top nav, moved out of App.tsx on Nov 30.
 * Syntax: a function component with its own useState/useRef; props come from App.
 * Logic: the nav's scroll state lives here so that folding into the dot re-renders only this
 *   bar. When it lived in App, every fold re-rendered the whole page (map included), which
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
   * @summary Floating-island nav state: style (top / glass / solid) and whether it is folded.
   * Syntax: one passive scroll listener inside useEffect, re-run when the screen changes; refs keep
   *   the last scroll position between events without re-rendering.
   * Logic: Home starts transparent over the hero, turns to glass, then solid. On every page, once
   *   the reader scrolls down past 160px the island folds into a dot at the top left so it stops
   *   covering content; it opens again near the top of the page or when the dot is clicked (and
   *   stays open until the reader scrolls on by another 240px). The phone menu closes on navigation.
   * Connection: classes nav-top / nav-glass / nav-solid / nav-collapsed / nav-open on .top-nav
   *   (src/styles/redesign.css, section 3).
   */
  const [navMode, setNavMode] = useState<"top" | "glass" | "solid">("solid");
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [folding, setFolding] = useState(false);
  // Syntax: boolean state. Logic: true once the page is far enough down that folding is allowed;
  // shows the fold button. Connection: set in the scroll effect, read by .nav-fold below.
  const [canFold, setCanFold] = useState(false);
  const lastY = useRef(0);
  const openedAt = useRef<number | null>(null);
  const foldTimer = useRef<number | null>(null);
  /**
   * @summary Folds and opens the island in two steps instead of one jump.
   * Syntax: window.setTimeout returns an id kept in foldTimer so a quick scroll back can cancel it.
   * Logic: fold = links fade out first (180ms, .nav-folding), then the bar shrinks into the dot.
   *   open = cancel any pending fold, the bar grows, and the links fade back in after it (CSS delay).
   * Connection: called by the scroll effect below and the .nav-dot button; styles in redesign.css §3.
   */
  const navRef = useRef<HTMLElement>(null);
  const modeRef = useRef(navMode);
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
  const fromRect = useRef<DOMRect | null>(null);
  const reduce = useReducedMotion();
  const fold = () => {
    if (foldTimer.current !== null) return;
    setFolding(true);
    foldTimer.current = window.setTimeout(() => {
      fromRect.current = navRef.current?.getBoundingClientRect() ?? null;
      setCollapsed(true);
      setFolding(false);
      foldTimer.current = null;
    }, 180);
  };
  const unfold = () => {
    if (foldTimer.current !== null) window.clearTimeout(foldTimer.current);
    foldTimer.current = null;
    setFolding(false);
    if (navRef.current?.classList.contains("nav-collapsed"))
      fromRect.current = navRef.current.getBoundingClientRect();
    setCollapsed(false);
  };
  /**
   * @summary Morphs the bar between the full island and the dot.
   * Syntax: useLayoutEffect runs after React changes the class but before the browser paints;
   *   el.animate() is the browser's Web Animations API; with no `fill` it leaves no inline styles,
   *   so CSS owns the bar again the moment the 0.5s tween ends.
   * Logic: FLIP by hand. Read the old box (saved in fromRect before the class changed), read the
   *   new box, start the bar at the old values and tween to the new ones, then hand control back
   *   to CSS. Real sizes instead of a scale transform, so the dot stays round and nothing squashes.
   *   Skipped when the system asks for reduced motion.
   * Connection: fromRect is filled by fold()/unfold() above; .nav-collapsed in redesign.css §3.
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
  }, [collapsed, navMode, reduce]);
  useEffect(() => {
    setMenuOpen(false);
    unfold();
    openedAt.current = null;
    lastY.current = 0;
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY.current;
      lastY.current = y;
      // Home: the bar only folds once it has turned solid brown (past the hero); over the hero
      // it stays the open capsule. Other pages: folding starts after 160px.
      let zone = y > 160;
      if (screen === "landing") {
        const heroH =
          document.querySelector(".home-hero")?.getBoundingClientRect().height ?? 700;
        setMode(y < 80 ? "top" : y < heroH - 72 ? "glass" : "solid");
        zone = y >= heroH - 72;
      } else setMode("solid");
      setCanFold(zone);
      if (!zone) {
        unfold();
        openedAt.current = null;
      } else if (dy > 4) {
        if (openedAt.current === null || y - openedAt.current > 240) {
          fold();
          openedAt.current = null;
        }
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [screen]);
  return (
    <>
    {/* Syntax: motion.nav with `layoutRoot`. Logic: the fold morph is the useLayoutEffect above;
        `layoutRoot` measures the underline inside the fixed
        bar, so it no longer floats up from below after the page has scrolled.
        Connection: collapsed state above; styles in redesign.css section 3. */}
    <motion.nav
      ref={navRef}
      layoutRoot
      style={{ borderRadius: collapsed && !menuOpen ? 26 : 28 }}
      className={
        "top-nav nav-" +
        navMode +
        (menuOpen ? " nav-open" : "") +
        (folding ? " nav-folding" : "") +
        (collapsed && !menuOpen ? " nav-collapsed" : "")
      }
      aria-label="Main navigation"
    >
      {/* Syntax: a small button shown while the bar is open in the fold zone. Logic: the manual
          way back to the dot after the reader opened it; pairs with .nav-dot (open).
          Connection: fold() above; .nav-fold in redesign.css section 3. */}
      {canFold && !collapsed && !menuOpen && (
        <button
          className="nav-fold"
          aria-label="Hide navigation"
          title="Hide navigation"
          onClick={() => {
            openedAt.current = null;
            fold();
          }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M9 3 5 7l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {/* Syntax: a button shown only while folded. Logic: one tap opens the island again where
          the reader is. Connection: .nav-dot in redesign.css. */}
      {collapsed && !menuOpen && (
        <button
          className="nav-dot"
          aria-label="Show navigation"
          onClick={() => {
            unfold();
            openedAt.current = window.scrollY;
          }}
        >
          nq
        </button>
      )}
      <button
        className="wordmark"
        onClick={() => navigate("landing")}
        aria-label={brand.name + " home"}
      >
        {brand.name}
      </button>
      <div className="nav-links">
        {(["explore", "shortlist", "compare"] as const).map((item) => (
          <button
            key={item}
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
            {(screen === item ||
              (item === "explore" && screen === "property") ||
              (item === "shortlist" && screen === "decision")) && (
              <motion.span layoutId="nav-underline" className="nav-underline" transition={navUnderline} />
            )}
            {item === "shortlist" && savedCount > 0 && (
              <span className="saved-count">{savedCount}</span>
            )}
          </button>
        ))}
        <button
          aria-current={screen === "neighborhoods" ? "page" : undefined}
          onClick={() => navigate("neighborhoods")}
        >
          Neighborhoods
          {screen === "neighborhoods" && <motion.span layoutId="nav-underline" className="nav-underline" transition={navUnderline} />}
        </button>
        <button
          aria-current={screen === "landlords" ? "page" : undefined}
          onClick={() => navigate("landlords")}
        >
          Landlords
          {screen === "landlords" && <motion.span layoutId="nav-underline" className="nav-underline" transition={navUnderline} />}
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
