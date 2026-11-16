import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/interactive.css";
import "./index.css";
import App from "./App.tsx";
import { AppErrorScreen, ErrorBoundary } from "./components/ErrorBoundary";

// Syntax: createRoot mounts React; ! tells TypeScript the root exists in index.html.
//   <ErrorBoundary fallback={...}> takes a function that returns what to show after a crash.
// Logic: StrictMode checks development behavior, not a second user-visible page. The boundary
//   sits above everything, so a render error anywhere shows "Something went wrong" with a
//   Reload button instead of an empty page.
// Connection: App owns the journey; index.css supplies the shared fonts/reset;
//   components/ErrorBoundary.tsx holds the boundary and its fallback screen.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary label="app" fallback={() => <AppErrorScreen />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
