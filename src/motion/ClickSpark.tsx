import { useEffect } from "react";

/**
 * @summary ClickSpark: a small burst of short lines where a main control is pressed.
 * Syntax: one pointerdown listener on the document (added in useEffect, removed on unmount); each
 *   burst is an absolutely positioned <svg> that removes itself after its animation ends.
 * Logic: only the controls that move the user forward get it (the primary button, a question
 *   choice and the helper dot) so it stays special. Never inside the map. Nothing happens when
 *   the system asks for reduced motion. Colour follows the control: brown for the helper, green
 *   otherwise. Dec 7: buttons marked data-bird (the save heart, "Save home") are skipped; saving
 *   now sends the NestQ bird to Shortlist instead (src/motion/BirdFlight.ts).
 * Connection: mounted once in App.tsx. Styles: .click-spark in src/styles/redesign.css, section 4.
 */
const targets =
  ".btn-primary, .button.primary, .choice-card, .save-heart, .helper-dot";

export function ClickSpark() {
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onDown = (e: PointerEvent) => {
      if (reduce?.matches) return;
      const el = (e.target as Element | null)?.closest(targets);
      if (!el || el.closest(".geography-panel") || (el as HTMLButtonElement).disabled) return;
      if (el.hasAttribute("data-bird")) return;
      const color = el.classList.contains("save-heart")
        ? "#B24D4D"
        : el.classList.contains("helper-dot")
          ? "#6E5546"
          : "#1F6B45";
      const size = 56;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "click-spark");
      svg.setAttribute("width", String(size));
      svg.setAttribute("height", String(size));
      svg.setAttribute("viewBox", "-28 -28 56 56");
      svg.style.left = e.clientX - size / 2 + "px";
      svg.style.top = e.clientY - size / 2 + "px";
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", String(Math.cos(a) * 10));
        line.setAttribute("y1", String(Math.sin(a) * 10));
        line.setAttribute("x2", String(Math.cos(a) * 18));
        line.setAttribute("y2", String(Math.sin(a) * 18));
        line.setAttribute("stroke", color);
        svg.appendChild(line);
      }
      document.body.appendChild(svg);
      svg.addEventListener("animationend", () => svg.remove(), { once: true });
      window.setTimeout(() => svg.remove(), 800);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
