import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { defaultPreferences, filterHomes, getDemoHomes } from "./data/demo";
import {
  Compare,
  Decision,
  Explore,
  Landing,
  Property,
  Shortlist,
  type DemoContext,
  type Screen,
} from "./screens";
import { PreferencesDialog } from "./components/PreferencesDialog";
import "./App.css";

const Landlords = lazy(() =>
  import("./evidenceScreens").then((module) => ({ default: module.Landlords })),
);
const Neighborhoods = lazy(() =>
  import("./evidenceScreens").then((module) => ({
    default: module.Neighborhoods,
  })),
);

const screens: Screen[] = [
  "landing",
  "explore",
  "property",
  "compare",
  "decision",
  "shortlist",
  "landlords",
  "neighborhoods",
];
const subscribe = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};
const getScreen = (): Screen => {
  const hash = window.location.hash.slice(1) as Screen;
  return screens.includes(hash) ? hash : "landing";
};

/** Syntax: JSON.parse restores an array; a try/catch handles blocked storage.
 * Logic: store only valid fictional home IDs, never profile/survey/private data.
 * Connection: the demo still works when local storage is unavailable. */
function readSaved(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem("riai-demo-saved") ?? "[]",
    );
    return Array.isArray(saved)
      ? saved.filter(
          (id): id is string =>
            typeof id === "string" && getDemoHomes().some((h) => h.id === id),
        )
      : [];
  } catch {
    return [];
  }
}

/** Syntax: React state stores values; useSyncExternalStore listens to URL changes.
 * Logic: App owns shared selections and filters; browser Back works with hashes.
 * Connection: all screens receive a single typed context and reusable actions. */
function App() {
  const screen = useSyncExternalStore(
    subscribe,
    getScreen,
    () => "landing" as Screen,
  );
  const homes = getDemoHomes();
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [selectedId, setSelectedId] = useState("024");
  const [saved, setSaved] = useState(readSaved);
  const [compare, setCompare] = useState<string[]>(["024", "018"]);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [optedIn, setOptedInState] = useState(false);
  const [introduction, setIntroduction] = useState("");
  const visible = filterHomes(homes, preferences);
  const selected = homes.find((h) => h.id === selectedId) ?? homes[0];
  const home =
    screen === "explore" &&
    visible.length &&
    !visible.some((h) => h.id === selected.id)
      ? visible[0]
      : selected;

  useEffect(() => {
    try {
      localStorage.setItem("riai-demo-saved", JSON.stringify(saved));
    } catch {
      /* Storage is optional; in-memory saves still work. */
    }
  }, [saved]);
  useEffect(() => {
    document.title = `RIAI — ${screen} / MVP1 Demo`;
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("main h1")?.focus();
  }, [screen]);
  const navigate = (next: Screen) => {
    window.location.hash = next;
    setNotice("");
  };
  const context: DemoContext = {
    home,
    homes,
    visible,
    preferences,
    saved,
    compare,
    optedIn,
    introduction,
    navigate,
    select: (id) => {
      setSelectedId(id);
      setNotice("");
    },
    toggleSave: (id) => {
      setSaved((old) =>
        old.includes(id) ? old.filter((item) => item !== id) : [...old, id],
      );
      setNotice(
        saved.includes(id)
          ? "Home removed from your shortlist."
          : "Sample home saved to your shortlist.",
      );
    },
    addCompare: (id) => {
      setCompare((old) =>
        old.includes(id) ? old : old.length < 2 ? [...old, id] : [old[0], id],
      );
      setSelectedId(id);
      navigate("compare");
    },
    setCompare,
    editPreferences: () => setEditing(true),
    resetPreferences: () => setPreferences(defaultPreferences),
    setAreaFilter: (area) => setPreferences((old) => ({ ...old, area })),
    setOptedIn: (value) => {
      setOptedInState(value);
      if (!value) setIntroduction("");
    },
    introduce: (name) =>
      setIntroduction(
        `Preview: “Hi ${name}, we share some routine preferences. Would you like to talk?” No message was sent.`,
      ),
    notify: setNotice,
  };
  const View = {
    landing: Landing,
    explore: Explore,
    property: Property,
    compare: Compare,
    decision: Decision,
    shortlist: Shortlist,
    landlords: Landlords,
    neighborhoods: Neighborhoods,
  }[screen];
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-view"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-view")?.focus();
        }}
      >
        Skip to content
      </a>
      <div className="demo-banner mono">
        MENTOR DEMO / MOCK HOMES + DATED PUBLIC RECORDS / NO LIVE AI ·{" "}
        <span>RIAI IS A WORKING DESIGN NAME</span>
      </div>
      {screen !== "landing" && (
        <nav className="top-nav" aria-label="Main navigation">
          <button className="wordmark" onClick={() => navigate("landing")}>
            RIAI
          </button>
          <div className="nav-links">
            {(
              [
                "explore",
                "shortlist",
                "compare",
                "neighborhoods",
                "landlords",
              ] as const
            ).map((item) => (
              <button
                key={item}
                aria-current={
                  screen === item ||
                  (item === "explore" && screen === "property") ||
                  (item === "shortlist" && screen === "decision")
                    ? "page"
                    : undefined
                }
                onClick={() => navigate(item)}
              >
                {item === "neighborhoods" ? "AREAS" : item.toUpperCase()}
                {item === "shortlist" && saved.length > 0 && (
                  <span className="saved-count">{saved.length}</span>
                )}
              </button>
            ))}
          </div>
          <span className="mono nav-location">BOSTON / MA</span>
        </nav>
      )}
      <div id="main-view" tabIndex={-1}>
        <Suspense
          fallback={
            <p className="screen-loading mono">OPENING THE EVIDENCE…</p>
          }
        >
          <View {...context} />
        </Suspense>
      </div>
      <div
        className={`toast ${notice ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {notice}
      </div>
      {editing && (
        <PreferencesDialog
          current={preferences}
          onClose={() => setEditing(false)}
          onApply={(p) => {
            setPreferences(p);
            setEditing(false);
            navigate("explore");
          }}
        />
      )}
    </div>
  );
}

export default App;
