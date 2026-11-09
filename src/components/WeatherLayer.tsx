import { useEffect, useRef } from "react";
import type { WeatherPreset } from "../live/weather";

/**
 * @summary Rain streaks or snowflakes over the map, drawn on one small 2D canvas (brief 04 §F18).
 * Syntax: `requestAnimationFrame` drives the loop; particles live in a plain array that is
 *   mutated in place (no React state per frame); `pointer-events: none` in CSS lets every click
 *   reach the map underneath.
 * Logic: at most 400 particles (fewer on small canvases). Rain falls fast as short slanted
 *   lines, snow drifts slowly as dots, and `windy` adds sideways speed. The loop stops while the
 *   tab is hidden and when the component unmounts. The parent does not render this component at
 *   all under `prefers-reduced-motion`, for clear/cloudy/fog weather, or in the simplified view.
 * Connection: CityMap.tsx mounts it inside `.city-stage`; `data-particles` exposes the count for
 *   tests/live-city.spec.ts. The preset comes from src/live/weather.ts.
 */
type Particle = { x: number; y: number; speed: number; drift: number; size: number };
export function WeatherLayer({ preset, windy }: { preset: Extract<WeatherPreset, "rain" | "snow">; windy: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let width = canvas.clientWidth,
      height = canvas.clientHeight;
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width;
      canvas.height = height;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const count = Math.min(400, Math.round((width * height) / (preset === "rain" ? 1800 : 2600)));
    canvas.dataset.particles = String(count);
    const wind = windy ? 3 : 0.6;
    const spawn = (anywhere: boolean): Particle => ({
      x: Math.random() * (width + 80) - 40,
      y: anywhere ? Math.random() * height : -10,
      speed: preset === "rain" ? 9 + Math.random() * 6 : 0.8 + Math.random() * 1.2,
      drift: (preset === "rain" ? 1 : 0.5) * wind * (0.6 + Math.random() * 0.8),
      size: preset === "rain" ? 9 + Math.random() * 6 : 1.2 + Math.random() * 1.8,
    });
    const particles = Array.from({ length: count }, () => spawn(true));
    let frame = 0;
    const draw = () => {
      context.clearRect(0, 0, width, height);
      context.strokeStyle = "rgba(87, 124, 141, 0.45)";
      context.fillStyle = "rgba(255, 255, 255, 0.9)";
      context.lineWidth = 1;
      context.beginPath();
      for (const p of particles) {
        p.x += p.drift;
        p.y += p.speed;
        if (p.y > height + 10 || p.x > width + 40) Object.assign(p, spawn(false));
        if (preset === "rain") {
          context.moveTo(p.x, p.y);
          context.lineTo(p.x - p.drift * 1.5, p.y - p.size);
        } else {
          context.moveTo(p.x + p.size, p.y);
          context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        }
      }
      if (preset === "rain") context.stroke();
      else context.fill();
      frame = requestAnimationFrame(draw);
    };
    // Hidden tab: stop drawing; visible again: restart.
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };
    document.addEventListener("visibilitychange", onVisibility);
    onVisibility();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [preset, windy]);
  return <canvas ref={ref} className="weather-particles" data-preset={preset} aria-hidden="true" />;
}
