import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * @summary Catches an exception thrown while rendering its children and shows a fallback
 *   instead of a blank page (docs/security-review.md F2).
 * Syntax: error boundaries must be class components: `static getDerivedStateFromError` switches
 *   state when a child throws, `componentDidCatch` receives the error for logging. `fallback` is
 *   a render prop that gets a `retry` function, which clears the error and renders the children
 *   again.
 * Logic: while there is no error, render the children untouched. After one, render the
 *   fallback. The error is written to the console once (message only reaches the visitor as a
 *   plain sentence, never a stack trace). A failed lazy `import()` (for example after a new
 *   release replaced the chunk files) lands here too.
 * Connection: src/main.tsx wraps the whole app with `AppErrorScreen`; NeighborhoodMap.tsx wraps
 *   the map with its own panel so a map failure leaves the rest of the page working. Without
 *   these, any render error unmounts React and the visitor sees a white screen.
 */
type Props = { children: ReactNode; fallback: (retry: () => void) => ReactNode; label: string };
type State = { failed: boolean };
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };
  static getDerivedStateFromError(): State {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("NestQ " + this.props.label + " failed to render:", error.message, info.componentStack?.split("\n")[1]?.trim() ?? "");
  }
  retry = () => this.setState({ failed: false });
  render() {
    return this.state.failed ? this.props.fallback(this.retry) : this.props.children;
  }
}

/**
 * @summary The plain full-page fallback: "Something went wrong" with a reload button.
 * Syntax: inline `style` objects, because this screen must not depend on the app's stylesheets
 *   or fonts having loaded; `var(--color-text, #2E2E2E)` reads the design token when tokens.css
 *   is present and falls back to the same value when it is not; `role="alert"` announces it.
 * Logic: say what happened in one sentence, offer Reload (a full page load, which also fetches
 *   fresh files after a release) and a link back to the start screen.
 * Connection: rendered by the top-level ErrorBoundary in src/main.tsx.
 */
export function AppErrorScreen() {
  return (
    <main role="alert" className="app-error" style={{ maxWidth: 520, margin: "15vh auto", padding: 24, fontFamily: "var(--font-body, system-ui, sans-serif)", color: "var(--color-text, #2E2E2E)" }}>
      <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>Something went wrong</h1>
      <p style={{ margin: "0 0 20px", lineHeight: 1.5 }}>This page hit an unexpected problem. Nothing was saved or sent. Reload to try again.</p>
      <button type="button" onClick={() => window.location.reload()} style={{ font: "inherit", padding: "10px 18px", borderRadius: 12, border: "1px solid var(--color-brand-primary, #6E5546)", background: "var(--color-brand-primary, #6E5546)", color: "var(--color-surface, #FFFFFF)", cursor: "pointer" }}>
        Reload
      </button>{" "}
      <a href="#landing" onClick={() => setTimeout(() => window.location.reload())} style={{ marginLeft: 12, color: "var(--color-brand-ink, #5A4438)" }}>
        Go to the start page
      </a>
    </main>
  );
}
