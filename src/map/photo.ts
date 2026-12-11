import type { Map as MapLibreMap } from "maplibre-gl";

/**
 * @summary Photo mode (brief 18 §6, an idea of the build's own): saves the map view as a PNG
 *   with a caption strip that says where, when, and where the data comes from.
 * Syntax: `map.once("render", fn)` runs `fn` right after the next frame is drawn, the only
 *   moment a WebGL canvas can be copied without keeping every frame in memory.
 *   `ctx.drawImage(glCanvas, 0, 0)` copies it onto an ordinary 2D canvas; `toBlob` turns that
 *   into a file; a temporary `<a download>` hands it to the browser's own save.
 * Logic: the picture is the 3D map only (no buttons, no cards): a clean shot. The strip under
 *   it carries the area, Boston's date and time, the word "preview" when the hour or weather
 *   shown is not the real one, and the sources. So a shared picture stays honest by itself.
 *   Nothing is uploaded: the file goes to the visitor's own downloads.
 * Connection: the "Save a photo" button in MapNext.tsx's tools; switch `features.photo`.
 */
export type PhotoCaption = { area: string; preview: string | null; sources: string };

export function savePhoto(map: MapLibreMap, caption: PhotoCaption): Promise<boolean> {
  return new Promise((resolve) => {
    map.once("render", () => {
      try {
        const source = map.getCanvas();
        const scale = source.width / Math.max(1, source.clientWidth);
        const strip = Math.round(64 * scale);
        const out = document.createElement("canvas");
        out.width = source.width;
        out.height = source.height + strip;
        const ctx = out.getContext("2d");
        if (!ctx) return resolve(false);
        ctx.drawImage(source, 0, 0);
        ctx.fillStyle = "#fffdfa";
        ctx.fillRect(0, source.height, out.width, strip);
        const when = new Date().toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
        const pad = Math.round(18 * scale);
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#2e2e2e";
        ctx.font = "600 " + Math.round(16 * scale) + "px 'DM Sans', system-ui, sans-serif";
        ctx.fillText(caption.area + ", Boston · " + when + (caption.preview ? " · " + caption.preview : ""), pad, source.height + strip * 0.34);
        ctx.fillStyle = "#686868";
        ctx.font = "400 " + Math.round(12 * scale) + "px 'DM Sans', system-ui, sans-serif";
        ctx.fillText(caption.sources, pad, source.height + strip * 0.72, out.width - pad * 2 - Math.round(90 * scale));
        ctx.fillStyle = "#1f6b45";
        ctx.font = "700 " + Math.round(16 * scale) + "px 'DM Sans', system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText("nestq.org", out.width - pad, source.height + strip * 0.5);
        out.toBlob((blob) => {
          if (!blob) return resolve(false);
          const link = document.createElement("a");
          const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
          link.href = URL.createObjectURL(blob);
          link.download = "nestq-" + caption.area.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + stamp + ".png";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 4000);
          resolve(true);
        }, "image/png");
      } catch {
        resolve(false); // a tainted or lost canvas: no photo, nothing else breaks
      }
    });
    map.triggerRepaint();
  });
}
