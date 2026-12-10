import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useInView } from "motion/react";
import { fadeUp, stagger, ease } from "./presets";

/**
 * @summary Reveal: content fades in and rises 12px the first time it scrolls into view.
 * Syntax: a motion.div with variants and `whileInView`; `viewport.once` stops it repeating.
 * Logic: used on page sections only, never on controls, so reading is never delayed.
 *   With reduced motion, MotionConfig (App.tsx) turns the movement into a plain fade.
 * Connection: HomeStory.tsx and NeighborhoodsPage.tsx sections; values from presets.ts.
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={fadeUp}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.15 }}
    >
      {children}
    </motion.div>
  );
}

/**
 * @summary StaggerList: children appear one after another, 40ms apart.
 * Syntax: a parent motion element with the `stagger` variants; each child uses <StaggerItem>.
 * Logic: `replayKey` restarts the sequence when the list itself changes (new filters, new sort).
 * Connection: ExplorePage results.
 */
export function StaggerList({
  children,
  className,
  replayKey,
  label,
}: {
  children: ReactNode;
  className?: string;
  replayKey: string;
  label?: string;
}) {
  return (
    <motion.section
      key={replayKey}
      className={className}
      aria-label={label}
      variants={stagger}
      initial="hidden"
      animate="show"
    >
      {children}
    </motion.section>
  );
}
export function StaggerItem({ children }: { children: ReactNode }) {
  return <motion.div variants={fadeUp}>{children}</motion.div>;
}

/**
 * @summary CountUp: a number that counts from 0 to its value once it is on screen.
 * Syntax: Motion's `animate(from, to, options)` drives a text node through a ref, so React does
 *   not re-render each frame. A non-numeric prefix/suffix (like "~" or " homes") is kept as is.
 * Logic: 0.8s, the shared curve; with reduced motion the final number shows at once.
 *   Brief 14 §D: three optional props let a group of numbers roll as one. `start` replaces the
 *   number's own "is it on screen" test, so every number in the group begins on the same frame;
 *   `duration` sets a shared length; `easeOut` slows them into their final value together.
 * Connection: Explore answers count, Landlords count tiles, Neighborhoods story stats; the
 *   "What's real here" tiles on Home (FactTiles in HomeStory.tsx) pass the three new props.
 */
export function CountUp({ value, start, duration = 0.8, easeOut = false }: { value: string | number; start?: boolean; duration?: number; easeOut?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const inView = start ?? seen;
  const text = String(value);
  const match = text.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/);
  useEffect(() => {
    const el = ref.current;
    if (!el || !match || !inView) return;
    const [, pre, num, post] = match;
    const target = Number(num.replace(/,/g, ""));
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || target === 0) {
      el.textContent = text;
      return;
    }
    const controls = animate(0, target, {
      duration,
      ease: easeOut ? "easeOut" : ease,
      onUpdate: (v) => {
        el.textContent = pre + Math.round(v).toLocaleString("en-US") + post;
      },
    });
    return () => controls.stop();
  }, [inView, text]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref}>{match ? match[1] + "0" + match[3] : text}</span>;
}

/**
 * @summary useAfterFirstPaint: true a moment after the page has drawn.
 * Syntax: a timeout inside useEffect, cleared on unmount.
 * Logic: the 3D map is the heaviest thing on a page (tiles, 3D buildings, camera moves). Starting
 *   it ~400ms later lets the page and its entrance animation finish first, so nothing stutters.
 * Connection: ExplorePage and NeighborhoodsPage mount NeighborhoodMap only when this is true.
 */
// eslint-disable-next-line react-refresh/only-export-components -- hook shared by pages; dev-only HMR note
export function useAfterFirstPaint(delay = 400) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), delay);
    return () => window.clearTimeout(t);
  }, [delay]);
  return ready;
}
