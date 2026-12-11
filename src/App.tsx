import {
  useMemo,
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
  getAllListingHomes,
  getInterfaceHomes,
  attachEvidence,
  variedHomes,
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
import { loadCardEvidence } from "./data/listingEvidence";
import { recordEvent, removePersonaItem, syncPreferences } from "./data/persona";
import { PersonaPanel } from "./components/PersonaPanel";
import { patchAnswers, reopenService } from "./HomeStory";
import { offeredArea } from "./data/pilotAreas";
import { PreferencesDialog } from "./components/PreferencesDialog";
import { AiHelper } from "./AiHelper";
import { MotionConfig } from "motion/react";
import { TopNav } from "./TopNav";
import { ClickSpark } from "./motion/ClickSpark";
import { ExplorePage } from "./pages/ExplorePage";
import { NeighborhoodsPage } from "./pages/NeighborhoodsPage";
import { ComparePage } from "./pages/ComparePage";
import { ShortlistPage } from "./pages/ShortlistPage";
import { LandlordsPage } from "./pages/LandlordsPage";
import { PropertyPage } from "./pages/PropertyPage";
import { DecisionPage } from "./pages/DecisionPage";
import { areaProfiles } from "./data/evidence";
import brand from "./data/brand.json" with { type: "json" };
import "./App.css";
import "./feedback.css";

/* Syntax: Record<Screen, string> makes the compiler demand a title for every page.
   Logic: the words after "NestQ — " in the browser tab. Connection: the title effect in App. */
const PAGE_TITLES: Record<Screen, string> = {
  landing: "",
  explore: "Explore rentals",
  property: "Home details",
  compare: "Compare homes",
  decision: "Before you decide",
  shortlist: "Your shortlist",
  landlords: "Check a building",
  neighborhoods: "Neighborhoods",
};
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
            [...getDemoHomes(), ...getAllListingHomes()].some(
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
  /* Syntax: lazy initial state from a function. Logic: the interface holds the shown listings of
     the five offered areas (640 of the 1,220 that pass the quality rule); the API merge below
     only refreshes rows already in this list, so it cannot bring another area back in.
     Connection: getInterfaceHomes() in src/data/demo.ts; interfaceAreas in src/data/pilotAreas.ts. */
  const [listingHomes, setListingHomes] = useState(getInterfaceHomes);
  const [listingServiceMessage, setListingServiceMessage] = useState("");
  /* Syntax: an effect that runs once; a Map from id to the API's copy of a home; `.catch` keeps
     the packaged data and sets a note. Logic: Explore holds and filters the whole packaged MAPC
     snapshot (2,492 listings). The API can return at most 100 rows per request, so its newest
     100 are merged over the packaged rows by id instead of replacing the list; the earlier
     `/api/listings?sample=4` request replaced it with a starter set and hid most matches
     (Allston under $2,000 showed 2 of 61). A wrong-shaped answer is ignored.
     Connection: backend/api.mjs /api/listings; src/data/demo.ts attachEvidence();
     tests/security.spec.ts rewrites this answer to check data links stay http(s) only. */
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
        const fresh = new Map(result.homes.map((h) => [h.id, h]));
        setListingHomes((current) =>
          current.map((h) => (fresh.has(h.id) ? attachEvidence(fresh.get(h.id) as Home) : h)),
        );
      })
      .catch(() => {
        if (!c.signal.aborted)
          setListingServiceMessage(
            "Listing API unavailable; showing the packaged, dated MAPC snapshot.",
          );
      });
    return () => c.abort();
  }, []);
  /* Syntax: an effect that runs once; `.then` re-maps the current homes; `.catch` ignores a failed
     chunk download. Logic: the slim card evidence is a separate lazy chunk (not in the main
     bundle), so after it arrives every home is re-run through attachEvidence to gain its chips
     and scores; without it the cards simply show no evidence. Connection:
     src/data/listingEvidence.ts loadCardEvidence(); src/data/demo.ts attachEvidence(). */
  useEffect(() => {
    let active = true;
    loadCardEvidence()
      .then(() => {
        if (active) setListingHomes((current) => current.map(attachEvidence));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const homes = examples ? getDemoHomes() : listingHomes;
  const [preferences, setPreferences] = useState(defaultPreferences);
  /* Syntax: effect keyed on the filter state. Logic: each filter the visitor changes becomes a
     persona signal, so browsing builds the persona the personalised review reads.
     Connection: src/data/persona.ts syncPreferences(); backend/persona.mjs. */
  useEffect(() => {
    syncPreferences(preferences, defaultPreferences);
  }, [preferences]);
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
  const [personaOpen, setPersonaOpen] = useState(false);
  /* Syntax: a window event listener, added once. Logic (brief 16): the map's roof card embeds the
     listing review, whose "See what NestQ thinks you want" link must open this same panel, but
     the map has no access to this component's state. Connection: src/map/RoofCard.tsx dispatches
     "nestq:open-persona". */
  useEffect(() => {
    const open = () => setPersonaOpen(true);
    window.addEventListener("nestq:open-persona", open);
    return () => window.removeEventListener("nestq:open-persona", open);
  }, []);
  // Syntax: a flag beside personaOpen. Logic: true when the panel was opened through the site
  // footer's "What NestQ saves" link, so it opens at that list. Connection: PersonaPanel.tsx.
  const [personaSaves, setPersonaSaves] = useState(false);
  const openDataNotice = () => {
    setPersonaSaves(true);
    setPersonaOpen(true);
  };
  const [notice, setNotice] = useState("");
  const [optedIn, setOptedInState] = useState(false);
  const [introduction, setIntroduction] = useState("");
  /* Syntax: useMemo recomputes only when the home list or a filter changes.
     Logic: every listing that passes the filters, across the full snapshot; Explore pages the
     cards itself. Connection: src/data/demo.ts filterHomes(); Explore in src/screens.tsx. */
  const visible = useMemo(() => filterHomes(homes, preferences), [homes, preferences]);
  const selected = homes.find((h) => h.id === selectedId) ?? homes[0];
  const home =
    screen === "explore" &&
    visible.length &&
    !visible.some((h) => h.id === selected.id)
      ? visible[0]
      : selected;
  /**
   * Syntax: a small helper plus one effect. `home.listing` exists only for real listings, so
   *   the fictional sample homes never count. The effect's cleanup runs when the visitor leaves
   *   the listing page or opens another home.
   * Logic (brief 12, learning persona): opening a real listing is one "open" event; leaving it
   *   after 30 seconds or more adds a "dwell" event with the seconds spent (capped at an hour).
   *   Each event carries the home's area, bedrooms and asking rent as shown, and is turned into
   *   points later by backend/persona.mjs. One click is worth 1 point and changes no review.
   * Connection: src/data/persona.ts recordEvent(); toggleSave and the compare actions below
   *   record "shortlist", "unshortlist" and "compare" the same way.
   */
  const note = (type: "open" | "shortlist" | "unshortlist" | "compare" | "dwell", id: string, seconds?: number) => {
    const h = homes.find((x) => x.id === id);
    if (h?.listing) recordEvent({ type, listingId: h.id, area: h.area, beds: h.beds, rent: h.rent, ...(seconds ? { seconds } : {}) });
  };
  useEffect(() => {
    if (screen !== "property" || !home.listing) return;
    const id = home.id;
    const started = Date.now();
    note("open", id);
    return () => {
      const seconds = Math.min(3600, Math.round((Date.now() - started) / 1000));
      if (seconds >= 30) note("dwell", id, seconds);
    };
  }, [screen, home.id]); // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * Syntax: `key` is an item key from the persona panel ("budget", "areas", "priority:quiet"…).
   * Logic: removing a stated answer must also put the matching Explore filter and saved service
   *   answer back to "no preference"; otherwise the next filter sync or the next visit to
   *   Explore would bring the answer straight back. Guesses and the visitor's own words have no
   *   filter, so only the persona changes.
   * Connection: PersonaPanel onRemove; src/data/persona.ts removePersonaItem(); HomeStory
   *   patchAnswers(); defaultPreferences in src/data/demo.ts.
   */
  const removePersonaAnswer = (key: string) => {
    removePersonaItem(key);
    if (key === "budget") {
      setPreferences((old) => ({ ...old, budget: defaultPreferences.budget }));
      patchAnswers((a) => ({ ...a, budget: 20000 }));
    } else if (key === "beds") {
      setPreferences((old) => ({ ...old, beds: defaultPreferences.beds }));
      patchAnswers((a) => ({ ...a, beds: 0 }));
    } else if (key === "areas") {
      setPreferences((old) => ({ ...old, area: "All areas" }));
      patchAnswers((a) => ({ ...a, area: "All areas" }));
    } else if (key === "maxCommuteMin") setPreferences((old) => ({ ...old, commute: defaultPreferences.commute }));
    else if (key === "moveIn") setPreferences((old) => ({ ...old, moveIn: "" }));
    else if (key === "priority:quiet") {
      setPreferences((old) => ({ ...old, quiet: false }));
      patchAnswers((a) => ({ ...a, priorities: a.priorities.filter((p) => p !== "quiet") }));
    }
  };
  useEffect(() => {
    try {
      localStorage.setItem("civue-demo-saved", JSON.stringify(saved));
    } catch {
      /* Optional storage: memory state still works. */
    }
  }, [saved]);
  /* Syntax: effect keyed on the page; PAGE_TITLES maps each Screen to the words in the tab.
     Logic: the tab reads "NestQ — <page>" in plain words (the home page shows the tagline, as
     index.html does), with no release name. Connection: PAGE_TITLES below the imports;
     tests/tab-title.spec.ts; scripts/check-pages.mjs expects the title to start with the brand. */
  useEffect(() => {
    document.title = brand.name + " — " + (screen === "landing" ? brand.tagline : PAGE_TITLES[screen]);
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
        (value ? getDemoHomes().slice(0, 2) : variedHomes(getInterfaceHomes(), 2)).map(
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
          note(removing ? "unshortlist" : "shortlist", id);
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
      if (!selectedNow) note("compare", id);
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
      note("compare", id);
      setCompare((old) =>
        old.includes(id) ? old : old.length < 2 ? [...old, id] : [old[0], id],
      );
      setSelectedId(id);
      navigate("compare");
    },
    setCompare,
    editPreferences: () => setEditing(true),
    openPersona: () => {
      setPersonaSaves(false);
      setPersonaOpen(true);
    },
    openDataNotice,
    resetPreferences: () => setPreferences(defaultPreferences),
    /* Syntax: offeredArea() maps any area name to one of the five or "All areas".
       Logic: preferences can arrive from saved answers written by an older version of the site;
       an area the interface no longer offers (Brookline, Dorchester…) becomes "All areas".
       Connection: src/data/pilotAreas.ts; ServiceSummary restores saved answers through here. */
    updatePreferences: (patch) =>
      setPreferences((old) => {
        const next = { ...old, ...patch };
        return { ...next, area: offeredArea(next.area) };
      }),
    setAreaFilter: (area) => setPreferences((old) => ({ ...old, area: offeredArea(area) })),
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
  /* Syntax: screen name → page component. Logic: Nov 29 redesign pages (src/pages) replace
     Explore, Compare, Shortlist, Neighborhoods and Landlords; the older screens stay imported
     in `legacyViews` so the team can switch back while reviewing. Dec 6 (v4.1): Property and
     Decision moved to src/pages too; the old ones are kept in legacyViews.
     Connection: Figma page "v4.1 · Brand refresh" (748:859). */
  const legacyViews = { Explore, Compare, Shortlist, Landlords, Neighborhoods, Property, Decision };
  void legacyViews;
  const View = {
    landing: Landing,
    explore: ExplorePage,
    property: PropertyPage,
    compare: ComparePage,
    decision: DecisionPage,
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
      {/* Syntax: <TopNav> owns its own scroll state. Logic: folding the bar re-renders only the bar,
          not the page under it, so the 0.5s morph keeps every frame. Connection: src/TopNav.tsx. */}
      <TopNav screen={screen} navigate={navigate} savedCount={saved.length} />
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
        {/* Syntax: rendered only while open, inside #main-view so the shared button and link
            styles apply; a modal <dialog> still sits above the whole page.
            Logic (brief 12): the editable persona. Removing an answer goes through
            removePersonaAnswer above; the empty state's button reopens the four questions.
            Connection: src/components/PersonaPanel.tsx; opened by context.openPersona. */}
        {personaOpen && (
          <PersonaPanel
            showSaves={personaSaves}
            onClose={() => setPersonaOpen(false)}
            onRemove={removePersonaAnswer}
            onAnswer={() => {
              setPersonaOpen(false);
              reopenService(navigate);
            }}
          />
        )}
      </div>
      {/* Syntax: one line of text. Logic (Dhruv, Dec 7): the footer keeps only the name and
          tagline. The old "Frontend demo · illustrative homes · no live AI" line was no longer
          true (homes are real listings, AI review is on), and the Sources and Photo credits links
          moved: sources are on Landlords, photo credits behind the ⓘ on Home ("What's real here").
          Connection: brand.json; .site-footer in src/styles/layout.css. */}
      <footer className="site-footer">
        <span>
          {brand.name} · {brand.tagline}
        </span>
        {/* Syntax: a button styled as a link (it opens a panel, it does not go to a page).
            Logic (Ved, Dec 8): the one entry point to what NestQ keeps, on every page; it opens
            the persona panel at "What NestQ saves". Connection: openDataNotice above;
            WhatNestqSaves in src/components/DataNotice.tsx; .footer-saves in redesign-pages.css. */}
        <button type="button" className="text-link footer-saves" onClick={openDataNotice}>
          What NestQ saves
        </button>
      </footer>
      {/* Syntax: props. Logic: the chat is told which page, listing and shortlist the visitor
          has (ids only), and can open a listing it mentioned. Sample homes are never sent:
          the server only knows real listings. Connection: src/AiHelper.tsx, backend/ai-chat.mjs.
          Brief 20 (chat context). Syntax: `compared` is filled on the Compare screen only, with the
          same ids, in the same order, that ComparePage lays out (`compare` filtered to homes that
          exist). Logic: "Which one is closer to the T?" was answered about the shortlist because
          the chat never knew which homes were on the page. Connection: ChatPage in
          src/data/chat.ts; `page.compared` in backend/ai-chat.mjs. */}
      <AiHelper
        navigate={navigate}
        page={{ screen, listingId: !examples && screen === "property" && selected ? selected.id : null, shortlist: examples ? [] : saved.filter((id) => homes.some((h) => h.id === id)), compared: !examples && screen === "compare" ? compare.filter((id) => homes.some((h) => h.id === id)) : [] }}
        openHome={(id) => {
          if (examples || !homes.some((h) => h.id === id)) return false;
          note("open", id);
          setSelectedId(id);
          navigate("property");
          return true;
        }}
      />
      <ClickSpark />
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
