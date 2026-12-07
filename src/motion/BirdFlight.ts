/**
 * @summary The "saved" flight: the NestQ bird flies from the heart that was pressed to the
 *   Shortlist link in the nav, then disappears there.
 * Syntax: one exported function, no React. It adds a fixed-position <img> to the page, moves it
 *   with the browser's Web Animations API (`element.animate`), and removes it when the flight
 *   ends. `getBoundingClientRect()` gives screen positions; the path is a quadratic curve sampled
 *   into keyframes, so only `transform` and `opacity` are animated.
 * Logic (Dhruv, Dec 7): this replaces the red spark on the heart. It runs only when a home is
 *   added, never when it is removed. The bird is the logo's own bird (public/brand/nestq-bird.svg,
 *   copied from the logo by scripts/build-hero-banner.mjs); it is not redrawn, only moved, tilted
 *   and turned to face the way it flies. It starts on the heart, rises in an arc, shrinks a
 *   little and fades out as it reaches Shortlist. If the nav has slid away while scrolling, an
 *   event asks it to come back so the landing spot is on screen. On phones the Shortlist link is
 *   inside the menu, so the bird flies to the menu button. People who ask for reduced motion get
 *   no flight; the heart and the Shortlist count still change.
 * Connection: called by the heart in src/pages/HomeCard.tsx and "Save home" in
 *   src/pages/PropertyPage.tsx. The landing spot is the nav button marked data-nav="shortlist"
 *   in src/TopNav.tsx, which also listens for the "nestq-show-nav" event. Style: .bird-flight in
 *   src/styles/redesign.css. Buttons that start a flight carry data-bird so
 *   src/motion/ClickSpark.tsx skips them. Test: tests/v4-demo-path.spec.ts.
 */
const BIRD_W = 52;
const BIRD_H = 37.4; // same 64:46 shape as the file's viewBox

/* Syntax: returns the centre point of the first visible candidate, or null.
   Logic: desktop → the Shortlist link; phone → the menu button; last resort → the logo. A nav
   that is hidden above the screen is measured where it will be once it slides back. */
function landingPoint(): { x: number; y: number } | null {
  const nav = document.querySelector<HTMLElement>(".top-nav");
  const spots = ['.top-nav [data-nav="shortlist"]', ".top-nav .nav-menu", ".top-nav .wordmark"];
  for (const selector of spots) {
    const el = document.querySelector<HTMLElement>(selector);
    const box = el?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) continue;
    const lift = nav?.classList.contains("nav-hidden") ? nav.offsetHeight + 24 : 0;
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 + lift };
  }
  return null;
}

export function flyBirdToShortlist(from: Element | null) {
  if (!from || typeof document === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  // Bring the nav back first, so the bird lands on something the visitor can see.
  window.dispatchEvent(new Event("nestq-show-nav"));
  const start = from.getBoundingClientRect();
  const end = landingPoint();
  if (!end || typeof HTMLElement.prototype.animate !== "function") return;
  const x0 = start.left + start.width / 2;
  const y0 = start.top + start.height / 2;
  const dx = end.x - x0;
  const dy = end.y - y0;
  const distance = Math.hypot(dx, dy);
  // The curve's middle point sits above the straight line, so the bird rises before it glides in.
  const cx = x0 + dx * 0.5;
  const cy = Math.min(y0, end.y) - Math.min(140, 40 + distance * 0.18);
  // The drawing faces left; flip it when the flight goes right.
  const face = dx > 0 ? -1 : 1;

  const bird = document.createElement("img");
  bird.className = "bird-flight";
  bird.src = import.meta.env.BASE_URL + "brand/nestq-bird.svg";
  bird.alt = "";
  bird.setAttribute("aria-hidden", "true");
  bird.width = BIRD_W;
  bird.height = BIRD_H;
  document.body.appendChild(bird);

  const steps = 16;
  const frames: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * end.x;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * end.y;
    // A light bob (two small tilts) reads as wing beats without redrawing the bird.
    const tilt = Math.sin(t * Math.PI * 6) * 7 * (1 - t);
    // Pop in over the heart, hold, then shrink into the Shortlist link.
    const scale = t < 0.12 ? 0.4 + (t / 0.12) * 0.7 : 1.1 - Math.max(0, t - 0.55) * 1.3;
    frames.push({
      offset: t,
      opacity: t < 0.08 ? t / 0.08 : t > 0.86 ? Math.max(0, (1 - t) / 0.14) : 1,
      transform:
        "translate(" + (x - BIRD_W / 2) + "px, " + (y - BIRD_H / 2) + "px) rotate(" + tilt.toFixed(1) + "deg) scale(" + (face * scale).toFixed(3) + ", " + scale.toFixed(3) + ")",
    });
  }
  const flight = bird.animate(frames, {
    // About a second: long enough to follow the bird, short enough not to hold anyone up.
    duration: Math.round(Math.min(1400, Math.max(900, 650 + distance * 0.6))),
    easing: "cubic-bezier(0.4, 0, 0.3, 1)",
    fill: "forwards",
  });
  const done = () => bird.remove();
  flight.addEventListener("finish", done, { once: true });
  flight.addEventListener("cancel", done, { once: true });
  window.setTimeout(done, 2000); // safety net if the tab was hidden mid-flight
}
