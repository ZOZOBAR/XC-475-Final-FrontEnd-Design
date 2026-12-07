/**
 * @summary NestQ motion presets: the only timings and curves the UI is allowed to use.
 * Syntax: plain objects typed with Motion's `Transition` / `Variants`; import them into
 *   `motion.*` components, e.g. <motion.div variants={fadeUp} initial="hidden" whileInView="show" />.
 * Logic: a commercial site should feel calm, so everything is short (150–320 ms), moves at most
 *   24 px, and animates only opacity / transform. One curve for tweens, two springs for things
 *   the hand touches. Wrap the app in <MotionConfig reducedMotion="user"> so people who turn on
 *   "reduce motion" get fades only.
 * Connection: needs `npm install motion` (Motion for React, previously Framer Motion). Not wired
 *   into any screen yet; it follows Figma page "MVP3-final-design (v3 · Nov 29)", frames 09 and 10.
 */
import type { Transition, Variants } from "motion/react";

/* Syntax: a cubic-bezier as a 4-number array. Logic: fast start, soft landing (same as BUCSSA).
   Connection: every tween below and the CSS variable --ease-out in src/styles/redesign.css use this curve. */
export const ease = [0.22, 1, 0.36, 1] as const;

/* Syntax: durations in seconds. Logic: micro = hover/press, ui = panels and steps, hero = photos.
   Connection: also mirrored as CSS variables for plain-CSS hovers. */
export const dur = { micro: 0.15, ui: 0.24, enter: 0.32, hero: 0.6 } as const;

/* Syntax: spring transitions. Logic: `snappy` for presses and the nav underline (no bounce you can
   see), `soft` for layout changes such as chips closing up or cards re-ordering.
   Connection: used by press, navUnderline and layoutSoft below. */
export const spring = {
  snappy: { type: "spring", stiffness: 500, damping: 38, mass: 0.8 } as Transition,
  soft: { type: "spring", stiffness: 300, damping: 32 } as Transition,
};

/* Syntax: variants with "hidden" and "show" keys. Logic: content rises 12 px and fades in once,
   when it scrolls into view. Connection: sections on Home, Neighborhoods, Landlords. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: dur.enter, ease } },
};

/* Syntax: a parent variant that delays each child by 40 ms. Logic: lists feel alive without
   waiting; capped by only animating the first six items. Connection: Explore results, Shortlist. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.04, delayChildren: 0.05 } },
};

/* Syntax: enter / center / exit variants that take a direction (+1 next, -1 back).
   Logic: service questions slide 24 px in the direction of travel; exit is quicker than enter.
   Connection: ServiceFlow with <AnimatePresence mode="wait" custom={direction}>. */
export const step: Variants = {
  enter: (d: number) => ({ opacity: 0, x: 24 * d }),
  center: { opacity: 1, x: 0, transition: { duration: dur.ui, ease } },
  exit: (d: number) => ({ opacity: 0, x: -24 * d, transition: { duration: 0.18, ease } }),
};

/* Syntax: props to spread on a motion.button. Logic: hover lifts 1 px, press shrinks to 0.98;
   colours stay in CSS (Figma Button states). Connection: every Button variant. */
export const press = {
  whileHover: { y: -1 },
  whileTap: { scale: 0.98, y: 0 },
  transition: spring.snappy,
};

/* Syntax: shared-layout transition for an element with layoutId="nav-underline".
   Logic: the orange underline slides to the new page instead of blinking.
   Connection: Nav island, active link. */
export const navUnderline: Transition = spring.snappy;

/* Syntax: a keyframe scale. Logic: one small pop when a home is saved, nothing when unsaved.
   Connection: Save (heart) button; the nav shortlist count uses the same pop. */
export const heartPop = {
  scale: [1, 1.2, 1],
  transition: { duration: 0.3, ease },
};

/* Syntax: transition for `layout` props. Logic: chips closing up, the AI dot growing into its
   panel, fold rows opening. Connection: Explore answer chips, AI helper, Fold row. */
export const layoutSoft: Transition = spring.soft;

/* Syntax: hero slideshow settings (seconds). Logic: slow cross-fade, gentle 6% zoom per slide,
   paused on hover; with reduced motion only the first photo shows.
   Connection: Home hero (Figma 01b). */
export const hero = { every: 6, fade: dur.hero, zoomTo: 1.06 } as const;

/**
 * @summary Timing for the Home nav morph (full-width hero bar ↔ capsule).
 * Syntax: a tween with an ease-in-out cubic-bezier, 0.5s.
 * Logic: slow enough to read as one shape morphing, not a jump; no bounce so it stays calm.
 * Connection: motion.nav `transition` in src/App.tsx; the CSS fade delays in redesign.css §3 match it.
 */
export const navFold: Transition = { type: "tween", duration: 0.5, ease: [0.65, 0, 0.35, 1] };
