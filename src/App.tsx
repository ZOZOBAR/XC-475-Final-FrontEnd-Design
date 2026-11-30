import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import {
  defaultPreferences,
  filterHomes,
  getDemoHomes,
  getListingHomes, variedHomes,
} from "./data/demo";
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
import { apiGet } from "./data/api";
import type { Home } from "./data/demo";
import { PreferencesDialog } from "./components/PreferencesDialog";
import { AiHelper } from "./AiHelper";
import { MotionConfig, motion } from "motion/react";
import { navUnderline } from "./motion/presets";
import { ExplorePage } from "./pages/ExplorePage";
import { NeighborhoodsPage } from "./pages/NeighborhoodsPage";
import { ComparePage } from "./pages/ComparePage";
import { ShortlistPage } from "./pages/ShortlistPage";
import { LandlordsPage } from "./pages/LandlordsPage";
import { areaProfiles } from "./data/evidence";
import { publicAsset } from "./data/assets";
import brand from "./data/brand.json" with { type: "json" };
import "./App.css";
import "./feedback.css";
/**
 * @summary App shell: hash-based screen switcher plus the shared state every screen reads.
 * Syntax: `useSyncExternalStore` subscribes to `hashchange` so the URL hash is the current screen;
 *   `lazy()` + `<Suspense>` load the evidence screens (landlords, neighborhoods) on demand.
 * Logic: hold preferences, saved and compare ids, the home source (live listings vs samples) and
 *   notices; fetch /api/listings once; build one DemoContext and render the screen for the hash.
 * Connection: rendered by src/main.tsx; screens come from src/screens.tsx and
 *   src/evidenceScreens.tsx, data from src/data/api.ts and src/data/demo.ts.
 */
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
/**
 * @summary How many homes the Compare screen lays out side by side today.
 * Syntax: one constant read by every compare control; nothing else hard-codes the number.
 * Logic: the existing Compare screen renders exactly two columns (Home A and Home B) and
 *   `addCompare` has always kept two ids, so the current rule in code is "two". Handoff V2 §8
 *   lists compare min/max as an open product question; this constant records present behaviour,
 *   it does not decide the question. Change it here (and the Compare layout) if the team does.
 * Connection: `toggleCompare`, the count and the "Compare selected" eligibility in screens.tsx.
 */
const COMPARE_SLOTS = 2;
const subscribe = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};
const getScreen = (): Screen => {
  const hash = window.location.hash.slice(1) as Screen;
  return screens.includes(hash) ? hash : "landing";
};
/** Syntax: parse validates stored IDs; try/catch handles restricted storage.
 * Logic: migrate the previous demo's saved IDs, never store survey/private data.
 * Connection: source-branch refresh preserves the user's harmless shortlist. */
function readSaved(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem("civue-demo-saved") ??
        localStorage.getItem("riai-demo-saved") ??
        "[]",
    );
    return Array.isArray(saved)
      ? saved.filter(
          (id): id is string =>
            typeof id === "string" &&
            [...getDemoHomes(), ...getListingHomes()].some(
              (home) => home.id === id,
            ),
        )
      : [];
  } catch {
    return [];
  }
}
/** Syntax: React state owns shared inputs; URL hash is an external store.
 * Logic: one action changes all views; browser Back retains working navigation.
 * Connection: no server/API is implied by these frontend state transitions. */
export default function App() {
  const screen = useSyncExternalStore(
    subscribe,
    getScreen,
    () => "landing" as Screen,
  );
  const [examples, setExamples] = useState(() => {
    try {
      return localStorage.getItem("nestq-home-source") === "sample";
    } catch {
      return false;
    }
  });
  const [listingHomes, setListingHomes] = useState(getListingHomes);
  const [listingServiceMessage, setListingServiceMessage] = useState("");
  useEffect(() => {
    const c = new AbortController();
    apiGet<{ homes: Home[] }>("/api/listings?limit=100", c.signal)
      .then((result) => {
        if (
          !Array.isArray(result.homes) ||
          !result.homes.length ||
          !result.homes.every(
            (h) =>
              typeof h.id === "string" &&
              Number.isFinite(h.rent) &&
              Number.isFinite(h.beds) &&
              h.listing &&
              h.commute === null,
          )
        )
          throw new Error("Invalid listing response");
        setListingHomes(result.homes);
      })
      .catch(() => {
        if (!c.signal.aborted)
          setListingServiceMessage(
            "Listing API unavailable; showing the packaged, dated MAPC snapshot.",
          );
      });
    return () => c.abort();
  }, []);
  const homes = examples ? getDemoHomes() : listingHomes;
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [selectedId, setSelectedId] = useState("024");
  const [saved, setSaved] = useState(readSaved);
  const [compare, setCompare] = useState<string[]>(
    // Listing records: two homes from different areas, so the default pair is a real comparison.
    // Sample homes keep their first two (tests select by those ids). See variedHomes() in demo.ts.
    (examples ? homes.slice(0, 2) : variedHomes(homes, 2)).map((h) => h.id),
  );
  /**
   * Syntax: a record from home id to "saving" or "error"; absent means settled (saved or not).
   * Logic (Handoff V2 §3, save contract): saving is optimistic and reversible. The home shows as
   *   saved at once, the write to this browser's localStorage is then attempted, and if that
   *   write fails the change is rolled back and the button offers a retry. Persistence is this
   *   browser only; nothing is synced and the UI says so.
   * Connection: `toggleSave` below; the Save button in screens.tsx reads `saveStatus[home.id]`.
   */
  const [saveStatus, setSaveStatus] = useState<Record<string, "saving" | "error">>({});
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
      localStorage.setItem("civue-demo-saved", JSON.stringify(saved));
    } catch {
      /* Optional storage: memory state still works. */
    }
  }, [saved]);
  useEffect(() => {
    document.title = brand.name + " — " + screen + " / MVP1";
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("main h1")?.focus();
  }, [screen]);
  const navigate = (next: Screen) => {
    window.location.hash = next;
    setNotice("");
  };
  const context: DemoContext = {
    listingServiceMessage,
    examples,
    setExamples: (value) => {
      setExamples(value);
      try {
        localStorage.setItem(
          "nestq-home-source",
          value ? "sample" : "listings",
        );
      } catch {
        /* Optional preference. */
      }
      setSelectedId("");
      setCompare(
        (value ? getDemoHomes().slice(0, 2) : variedHomes(getListingHomes(), 2)).map(
          (h) => h.id,
        ),
      );
    },
    home,
    homes,
    visible,
    preferences,
    saved: saved.filter((id) => homes.some((h) => h.id === id)),
    compare,
    optedIn,
    introduction,
    navigate,
    select: (id) => {
      setSelectedId(id);
      setNotice("");
    },
    saveStatus,
    compareSlots: COMPARE_SLOTS,
    toggleSave: (id) => {
      const previous = saved,
        removing = saved.includes(id),
        next = removing ? saved.filter((item) => item !== id) : [...saved, id];
      setSaved(next);
      setSaveStatus((old) => ({ ...old, [id]: "saving" }));
      // The write is attempted after the optimistic paint; success is only announced once it held.
      Promise.resolve().then(() => {
        try {
          localStorage.setItem("civue-demo-saved", JSON.stringify(next));
          setSaveStatus((old) => {
            const rest = { ...old };
            delete rest[id];
            return rest;
          });
          setNotice(
            removing
              ? "Home removed. You can save it again."
              : selected.listing
                ? "Listing snapshot saved; availability is unverified."
                : "Sample home saved to your shortlist.",
          );
        } catch {
          setSaved(previous);
          setSaveStatus((old) => ({ ...old, [id]: "error" }));
          setNotice("Could not save in this browser's storage. Nothing was changed; you can retry.");
        }
      });
    },
    toggleCompare: (id) => {
      const selectedNow = compare.includes(id);
      setCompare((old) =>
        old.includes(id)
          ? old.filter((item) => item !== id)
          : old.length < COMPARE_SLOTS
            ? [...old, id]
            : [...old.slice(0, COMPARE_SLOTS - 1), id],
      );
      setNotice(
        selectedNow
          ? "Removed from compare."
          : compare.length < COMPARE_SLOTS
            ? "Selected for compare."
            : "Compare shows " + COMPARE_SLOTS + " homes side by side; the most recent selection was replaced.",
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
    updatePreferences: (patch) =>
      setPreferences((old) => ({ ...old, ...patch })),
    setAreaFilter: (area) => setPreferences((old) => ({ ...old, area })),
    setOptedIn: (value) => {
      setOptedInState(value);
      if (!value) setIntroduction("");
    },
    introduce: (name) =>
      setIntroduction(
        "Preview: “Hi " +
          name +
          ", we share some routine preferences. Would you like to talk?” No message was sent.",
      ),
    notify: setNotice,
  };
  /**
   * @summary Floating-island nav state: top (over the Home hero), glass, or solid.
   * Syntax: a scroll listener (passive) inside useEffect, re-run when the screen changes.
   * Logic: only Home has a hero; under 80px it is "top", until the hero's bottom it is "glass",
   *   after it "solid". Other screens are always solid. The phone menu closes on every navigation.
   * Connection: classes nav-top / nav-glass / nav-solid / nav-open on .top-nav (src/styles/redesign.css).
   */
  const [navMode, setNavMode] = useState<"top" | "glass" | "solid">("solid");
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
    if (screen !== "landing") {
      setNavMode("solid");
      return;
    }
    const onScroll = () => {
      const heroH =
        document.querySelector(".home-hero")?.getBoundingClientRect().height ?? 700;
      const y = window.scrollY;
      setNavMode(y < 80 ? "top" : y < heroH - 72 ? "glass" : "solid");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [screen]);
  /* Syntax: screen name → page component. Logic: Nov 29 redesign pages (src/pages) replace
     Explore, Compare, Shortlist, Neighborhoods and Landlords; the older screens stay imported
     in `legacyViews` so the team can switch back while reviewing. Property and Decision are
     unchanged. Connection: Figma page "MVP3-final-design (v3 · Nov 29)". */
  const legacyViews = { Explore, Compare, Shortlist, Landlords, Neighborhoods };
  void legacyViews;
  const View = {
    landing: Landing,
    explore: ExplorePage,
    property: Property,
    compare: ComparePage,
    decision: Decision,
    shortlist: ShortlistPage,
    landlords: LandlordsPage,
    neighborhoods: NeighborhoodsPage,
  }[screen];
  // Syntax: a class sets inherited CSS tokens. Logic: selected area guides the
  // palette; all-area comparison stays neutral. Connection: screens share state.
  const activeArea = ["property", "decision", "shortlist"].includes(screen)
    ? home.area
    : screen === "explore" && preferences.area === "All areas"
      ? home.area
      : preferences.area;
  const theme =
    areaProfiles.find((profile) => profile.name === activeArea)?.theme ??
    "neutral";
  return (
    /* Syntax: MotionConfig wraps the app. Logic: reducedMotion="user" follows the system setting,
       so people who turn on Reduce Motion get fades only. Connection: every motion.* element. */
    <MotionConfig reducedMotion="user">
    <div
      className={"app-shell screen-" + screen + " theme-" + theme}
      data-area-theme={theme}
    >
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
      <nav
        className={"top-nav nav-" + navMode + (menuOpen ? " nav-open" : "")}
        aria-label="Main navigation"
      >
        <button
          className="wordmark"
          onClick={() => navigate("landing")}
          aria-label={brand.name + " home"}
        >
          {brand.name}
        </button>
        <div className="nav-links">
          {(["explore", "shortlist", "compare"] as const).map((item) => (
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
              {item[0].toUpperCase() + item.slice(1)}
              {(screen === item ||
                (item === "explore" && screen === "property") ||
                (item === "shortlist" && screen === "decision")) && (
                <motion.span layoutId="nav-underline" className="nav-underline" transition={navUnderline} />
              )}
              {item === "shortlist" && saved.length > 0 && (
                <span className="saved-count">{saved.length}</span>
              )}
            </button>
          ))}
          <button
            aria-current={screen === "neighborhoods" ? "page" : undefined}
            onClick={() => navigate("neighborhoods")}
          >
            Neighborhoods
            {screen === "neighborhoods" && <motion.span layoutId="nav-underline" className="nav-underline" transition={navUnderline} />}
          </button>
          <button
            aria-current={screen === "landlords" ? "page" : undefined}
            onClick={() => navigate("landlords")}
          >
            Landlords
            {screen === "landlords" && <motion.span layoutId="nav-underline" className="nav-underline" transition={navUnderline} />}
          </button>
        </div>
        <span className="nav-location">Boston, MA</span>
        {/* Syntax: a toggle button shown only on phones (src/styles/redesign.css). Logic: opens the links as a
            panel inside the island. Connection: menuOpen state above. */}
        <button
          className="nav-menu"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? "✕" : "☰"}
        </button>
      </nav>
      <div id="main-view" tabIndex={-1}>
        <Suspense
          fallback={
            <p className="screen-loading" role="status">
              Opening the evidence…
            </p>
          }
        >
          <View {...context} />
        </Suspense>
      </div>
      <footer className="site-footer">
        <span>
          {brand.name} · {brand.tagline}
        </span>
        <span>
          Frontend demo · illustrative homes · dated public records · no live AI
        </span>
        <button onClick={() => navigate("landlords")}>
          Sources & coverage ↗
        </button>
        <a
          href={publicAsset("civue/photos/credits.html")}
          target="_blank"
          rel="noreferrer"
        >
          Photo credits ↗
        </a>
      </footer>
      <AiHelper navigate={navigate} />
      <div
        className={"toast " + (notice ? "visible" : "")}
        role="status"
        aria-live="polite"
      >
        {notice}
      </div>
      {editing && (
        <PreferencesDialog
          current={preferences}
          onClose={() => setEditing(false)}
          onApply={(next) => {
            setPreferences(next);
            setEditing(false);
            navigate("explore");
          }}
        />
      )}
    </div>
    </MotionConfig>
  );
}
