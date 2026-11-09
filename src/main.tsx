import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/interactive.css";
import "./index.css";
import App from "./App.tsx";

// Syntax: createRoot mounts React; ! tells TypeScript the root exists in index.html.
// Logic: StrictMode checks development behavior, not a second user-visible page.
// Connection: App owns the journey; index.css supplies the shared fonts/reset.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
