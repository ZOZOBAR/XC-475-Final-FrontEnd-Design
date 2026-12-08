import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/interactive.css";
import "./index.css";
import App from "./App.tsx";
import { AppErrorScreen, ErrorBoundary } from "./components/ErrorBoundary";
import { startTracking } from "./data/track";
// Syntax: side-effect CSS import, placed after App so its rules come later in the bundle.
// Logic: the neumorphic layer (Figma-measured) overrides App.css at equal specificity.
// Connection: src/styles/neumorphic.css; delete this line to restore the previous look.
import "./styles/neumorphic.css";
// Connection: type scale (src/styles/typography.css) loads last so its roles win.
import "./styles/typography.css";
// Connection: page layout for the clean demo (src/styles/layout.css); last, so it can place
//   what the two files above style. Delete this line to return to the previous layout.
import "./styles/layout.css";

// Syntax: createRoot mounts React; ! tells TypeScript the root exists in index.html.
//   <ErrorBoundary fallback={...}> takes a function that returns what to show after a crash.
// Logic: StrictMode checks development behavior, not a second user-visible page. The boundary
//   sits above everything, so a render error anywhere shows "Something went wrong" with a
//   Reload button instead of an empty page.
// Connection: App owns the journey; index.css supplies the shared fonts/reset;
//   components/ErrorBoundary.tsx holds the boundary and its fallback screen.
// Syntax: one call before React mounts. Logic: records page views, time on page and the exit
//   page for analysis after Demo Day, only when both AI switches are on; it adds four
//   window/tab listeners and touches no page content. Connection: src/data/track.ts;
//   remove this line and nothing is recorded.
// Dec 8 (Ved): recording stays OFF on the live site until the per-page hooks exist, even with
//   both AI switches on. Syntax: `import.meta.env.VITE_ACTIVITY` is fixed at build time; the
//   localStorage switch is per browser (the tests use it). Logic: only a build made with
//   VITE_ACTIVITY=on, or a browser with nestq-activity = "on", ever calls startTracking(), so
//   nestq.org sends nothing to /api/ai/activity. Connection: tests/activity.spec.ts.
const activityOn = (() => {
  try {
    return import.meta.env.VITE_ACTIVITY === "on" || localStorage.getItem("nestq-activity") === "on";
  } catch {
    return false;
  }
})();
if (activityOn) startTracking();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary label="app" fallback={() => <AppErrorScreen />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
// Syntax: side-effect CSS import, last so it wins. Logic: Nov 29 v3 design (type, nav, buttons, Home).
// Connection: sr./styles/redesign.css; remove this line to return to the clean-demo look.
import "./styles/redesign.css";
import "./styles/redesign-pages.css";
