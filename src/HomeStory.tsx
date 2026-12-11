import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DemoContext } from "./screens";
import { areaProfile } from "./data/evidence";
import { interfaceAreaNames } from "./data/pilotAreas";
import { AnimatePresence, motion, useInView } from "motion/react";
import { step as stepMotion, layoutSoft } from "./motion/presets";
import { Reveal, CountUp } from "./motion/MotionParts";
import { Emoji, InfoTip, NestqBird } from "./components/BrandUi";
import { HomeFeatures } from "./components/HomeFeatures";
import { countTail, listingsSource, realListingsLine } from "./data/demo";
import { applySignal, emptyPersona, personaItems, removeItem, type Persona } from "../backend/persona.mjs";
import { getPersona, recordSignal, removePersonaItem, understandWords, WORDS_MAX } from "./data/persona";
import brand from "./data/brand.json" with { type: "json" };
import siteFacts from "./data/site-facts.json" with { type: "json" };
import { publicAsset } from "./data/assets";

/**
 * @summary Answers from the "Find my neighborhood" service, kept for the Explore summary.
 * Syntax: a plain object type; `priorities` is a short list of ids chosen in question 4.
 * Logic: area, budget, beds and move-in also go into App preferences (they filter Explore);
 *   priorities only decide which follow-up links Explore offers, so they live here only.
 * Connection: written by ServiceFlow, read and edited by ServiceSummary (Explore, screens.tsx).
 */
export type ServiceAnswers = {
  area: string;
  budget: number;
  beds: number;
  moveIn: string;
  priorities: string[];
};
const answersKey = "nestq-service-answers";
const openKey = "nestq-open-service";

/**
 * @summary Read or write the saved answers without crashing when storage is blocked.
 * Syntax: try/catch around localStorage (Safari private mode and some frames throw).
 * Logic: storage is a convenience; if it fails the flow still works, Explore shows no summary.
 * Connection: ServiceFlow (write), ServiceSummary (read/write), reopenService (flag).
 */
// eslint-disable-next-line react-refresh/only-export-components -- shared with Explore; dev-only HMR note
export function readAnswers(): ServiceAnswers | null {
  try {
    const raw = localStorage.getItem(answersKey);
    return raw ? (JSON.parse(raw) as ServiceAnswers) : null;
  } catch {
    return null;
  }
}
function writeAnswers(a: ServiceAnswers | null) {
  try {
    if (a) localStorage.setItem(answersKey, JSON.stringify(a));
    else localStorage.removeItem(answersKey);
  } catch {
    /* storage blocked: the summary simply won't show */
  }
}
/**
 * @summary Changes the saved answers from outside the service (the persona panel).
 * Syntax: `patch` receives the current answers and returns the new ones; a custom window event
 *   tells a mounted ServiceSummary to read them again.
 * Logic: when the visitor removes "Budget" in the persona panel, the saved answer must go too,
 *   or Explore would put it back the next time it opens. No saved answers means nothing to do.
 * Connection: App.tsx removePersonaAnswer(); ServiceSummary listens for "nestq-answers".
 */
// eslint-disable-next-line react-refresh/only-export-components -- shared with App; dev-only HMR note
export function patchAnswers(patch: (a: ServiceAnswers) => ServiceAnswers) {
  const a = readAnswers();
  if (!a) return;
  writeAnswers(patch(a));
  window.dispatchEvent(new Event("nestq-answers"));
}
/** Syntax: sets a one-time flag, then navigates home.
 * Logic: Explore's "Edit answers" reopens the service on Home with the saved answers.
 * Connection: HomeStory reads and clears the flag when it mounts. */
// eslint-disable-next-line react-refresh/only-export-components -- shared with Explore; dev-only HMR note
export function reopenService(navigate: DemoContext["navigate"]) {
  try {
    localStorage.setItem(openKey, "1");
  } catch {
    /* ignore */
  }
  navigate("landing");
}

/* Dec 7 (emoji map, Figma 883:159 row 3): each choice gets the Fluent icon that means the same thing
   on every page (cap = campus, moon = quiet, building = landlord, money bag = rent). */
const priorityOptions = [
  { id: "campus", label: "Close to campus", hint: "How you'd get to class", icon: "graduation_cap" },
  { id: "quiet", label: "Quiet streets", hint: "Calmer blocks to sleep and study", icon: "crescent_moon" },
  { id: "landlord", label: "A reliable landlord", hint: "Repair and heat history", icon: "office_building" },
  { id: "price", label: "Lower rent", hint: "Stretch the budget further", icon: "money_bag" },
];
const areaHint: Record<string, string> = {
  Fenway: "Campus energy with a park in the middle.",
  "Mission Hill": "Hilltop streets near the medical area.",
  "Back Bay": "Brownstone rows near Copley and the river.",
};
/* Syntax: a path under Vite's site base. Logic (Dhruv, Dec 7): one NestQ banner replaces the four
   rotating area photos: an original drawing of Boston row houses at dusk with the NestQ bird on
   a roof. The bird hops and a few windows fade inside the SVG file itself; both stop for people
   who ask for reduced motion. Connection: file written by scripts/build-hero-banner.mjs;
   .hero-banner in src/styles/redesign.css. The old useSlides() hook and dots are gone. */
const banner = import.meta.env.BASE_URL + "brand/nestq-banner.svg";
/* The bird's box inside the banner's 1600×800 drawing (printed by scripts/build-hero-banner.mjs). */
const BIRD_BOX = { x: 1055.9, y: 253, w: 128, h: 92 };

/**
 * @summary The home banner with a tappable bird (Dec 7 night, Siyu: "tap the bird, it hops").
 * Syntax: the banner stays one <img>; a transparent <button> is placed over the bird by reading the
 *   image's box and its object-fit/object-position (cover, x% 100%) with a ResizeObserver. A tap swaps
 *   the URL fragment between #hop-a and #hop-b; the SVG's :target rules play a one-off jump.
 * Logic: an <img> cannot take clicks inside its drawing, and the site's CSP blocks inline SVG styles,
 *   so the fragment carries the tap into the file. Alternating fragments restarts the jump each tap.
 * Connection: HomeStory hero; #hop-a/#hop-b and .jump in scripts/build-hero-banner.mjs; .bird-tap CSS.
 */
function HeroBanner() {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [hop, setHop] = useState<"" | "a" | "b">("");
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    const img = imgRef.current;
    if (!img || typeof ResizeObserver === "undefined") return;
    const place = () => {
      const w = img.clientWidth, h = img.clientHeight;
      if (!w || !h) return;
      const scale = Math.max(w / 1600, h / 800);
      const px = parseFloat(getComputedStyle(img).objectPosition.split(" ")[0]) / 100 || 0.82;
      const offX = (w - 1600 * scale) * px, offY = h - 800 * scale;
      setBox({ left: offX + BIRD_BOX.x * scale, top: offY + BIRD_BOX.y * scale, width: BIRD_BOX.w * scale, height: BIRD_BOX.h * scale });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(img);
    return () => ro.disconnect();
  }, []);
  return (
    <>
      <img ref={imgRef} className="hero-banner" src={banner + (hop ? "#hop-" + hop : "")} alt="" />
      {box && (
        <button
          type="button"
          className="bird-tap"
          aria-label="Tap the NestQ bird"
          style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
          onClick={() => setHop((h) => (h === "a" ? "b" : "a"))}
        />
      )}
    </>
  );
}
/* Syntax: Date + toLocaleDateString with a fixed UTC zone, so "2026-12-03" reads "Dec 3, 2026"
   in every browser time zone. Logic: the last day covered by the building records in the
   address check. Connection: src/data/site-facts.json; the buildings tile in "What's real here". */
const recordsThrough = new Date(siteFacts.buildings.recordsThrough + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * @summary The Home page: brand story first, one clear way into the service.
 * Syntax: function component; `open` controls the full-screen ServiceFlow overlay.
 * Logic: Hero (one promise, one button) → problems from our interviews → three steps → one
 *   plain note about the data → closing button (Figma 01 · Home, node 674:159).
 * Connection: rendered by Landing() in screens.tsx; finishing ServiceFlow opens Explore.
 */
export function HomeStory({ context }: { context: DemoContext }) {
  /* Syntax: lazy initial state (runs once on mount). Logic: "Edit answers" on Explore leaves a
     flag so Home opens straight into the questions; reading it here avoids a second render.
     Connection: reopenService() below writes the flag. */
  const [open, setOpen] = useState(() => {
    try {
      if (localStorage.getItem(openKey)) {
        localStorage.removeItem(openKey);
        return true;
      }
    } catch {
      /* storage blocked: start closed */
    }
    return false;
  });
  const start = () => setOpen(true);
  return (
    <main className="landing-page" aria-label="NestQ home">
      {/* Syntax: one decorative <img> behind the text (alt="" because the headline carries the
          meaning). Logic: a single brand banner, no slideshow, so nothing to pause or page through.
          Connection: `banner` above; .hero-banner in src/styles/redesign.css. */}
      <section className="home-hero">
        <HeroBanner />
        <div className="hero-content">
          {/* Syntax: a <p> above the <h1>, so the page still has one h1. Logic (Dhruv, Dec 7): the
              first page had no "NestQ" anywhere; the name is set as text in the brand's own style
              (no second logo: the nest mark stays in the nav only). Needs Siyu's look.
              Connection: brand.json name; .hero-wordmark in src/styles/redesign.css. */}
          <p className="hero-wordmark">{brand.name}</p>
          <h1>Know the neighborhood before you sign the lease.</h1>
          <div className="hero-actions">
            <button className="btn btn-primary btn-breathe" onClick={start}>
              Find my neighborhood
            </button>
            <button
              className="btn btn-on-photo"
              onClick={() => context.navigate("landlords")}
            >
              Have an address? Check it
            </button>
          </div>
        </div>
      </section>

      {/* Syntax: the feature bento (map, live area, building check), straight under the hero.
          Logic (Siyu + professor, Dec 7): the three features are seen on the first screen, each with
          its way in. "Three steps" (photos, no links) is removed: these cards replace it.
          Connection: src/components/HomeFeatures.tsx; Figma A2 891:161. */}
      <HomeFeatures context={context} />
      {/* Syntax: two-column section; the right card is a list of icon rows.
          Logic: each problem is something participants said in our Oct–Nov interviews (v4.1:
          eyebrow and source line folded into the subtitle). Connection: static copy. */}
      <Reveal>
<section className="home-section home-problem-v41">
        <div>
          <h2 className="section-title">Renting in Boston from far away is guesswork.</h2>
          <p className="supporting-text">What students told us in interviews.</p>
        </div>
        <ul className="icon-rows-card">
          {[
            ["station", "Which area fits me?", "Listing sites show apartments, not what living on that street is like."],
            ["house", "Is the listing real?", "Photos and prices don't tell you the condition of the place."],
            ["office_building", "Is the landlord reliable?", "Repair, heat and pest history is public, but hard to find."],
          ].map(([icon, h, p]) => (
            <li key={h}>
              <Emoji name={icon} size={28} />
              <div><strong>{h}</strong><span>{p}</span></div>
            </li>
          ))}
        </ul>
      </section>
</Reveal>


      {/* Syntax: four number tiles + an ⓘ; every number is read from the data, none is typed.
          Logic: the data in four facts; caveats behind ⓘ (v4.1: no small print by default).
          Dec 7 (Dhruv): the area tile now counts the five interface areas (it said 4), and a new
          tile says how many Boston buildings the address check can look up. Photo credits moved
          here from the footer: the area photos are CC BY / CC BY-SA and must stay credited.
          Connection: context.homes (src/data/demo.ts); interfaceAreaNames (src/data/pilotAreas.ts);
          src/data/site-facts.json (scripts/build-site-facts.mjs); RentSmart snapshot date from
          LandlordsPage. */}
      <Reveal>
<section className="home-section">
        <div className="section-title-row">
          <h2 className="section-title">What's real here</h2>
          <InfoTip label="About this data">
            Homes are real listings posted in September 2026: a dated sample, not live
            availability. Photos show the area, not the apartment. Building records come from the
            City of Boston; the address check covers residential buildings on the City's FY2026
            tax roll.{" "}
            <a href={publicAsset("civue/photos/credits.html")} target="_blank" rel="noopener noreferrer">Photo credits ↗</a>
          </InfoTip>
        </div>
        <FactTiles
          tiles={[
            ["house", String(context.homes.filter((h) => h.listing).length), "real listings", "MAPC · Sept 2026"],
            ["office_building", siteFacts.buildings.residential.toLocaleString("en-US"), "Boston buildings to look up", "City of Boston · records to " + recordsThrough],
            ["station", String(interfaceAreaNames.length), "areas covered", interfaceAreaNames.join(" · ")],
            ["clipboard", "Oct 14", "city records updated", "City of Boston RentSmart"],
          ]}
        />
      </section>
</Reveal>

      <Reveal>
<section className="home-section home-closing">
        <div className="closing-panel">
          <h2 className="section-title">Ready to find your nest?</h2>
          <button className="btn btn-primary btn-breathe" onClick={start}>
            Find my neighborhood
          </button>
        </div>
      </section>
</Reveal>

      {open && <ServiceFlow context={context} onClose={() => setOpen(false)} />}
    </main>
  );
}

/**
 * @summary The four "What's real here" tiles; their numbers roll up together (brief 14 §D).
 * Syntax: `useInView(ref, { once: true })` turns true the first time the list is on screen;
 *   that one flag is handed to every CountUp as `start`. `/^[\d,]+$/` tests for a plain number.
 * Logic: all plain numbers start on the same frame and share one 1.2 s ease-out, so they also
 *   end together: the big number visibly runs faster than the small one. A value that is not a
 *   plain number (the date "Oct 14") does not roll. With reduced motion CountUp shows the final
 *   value at once. Screen readers get only the final value: the rolling digits are aria-hidden
 *   and the real number sits beside them in a visually hidden span.
 * Connection: rendered once in HomeStory's "What's real here" section; values are the same data
 *   the tiles showed before. CountUp is in src/motion/MotionParts.tsx; .fact-tiles in CSS.
 */
function FactTiles({ tiles }: { tiles: (readonly [icon: string, n: string, label: string, src: string])[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  return (
    <ul className="fact-tiles" ref={ref}>
      {tiles.map(([icon, n, label, src]) => (
        <li key={label} className="bento-card">
          <Emoji name={icon} size={28} />
          <strong className="big-number">
            {/^[\d,]+$/.test(n) ? (
              <>
                <span aria-hidden="true">
                  <CountUp value={n} start={inView} duration={1.2} easeOut />
                </span>
                <span className="sr-only">{n}</span>
              </>
            ) : (
              n
            )}
          </strong>
          <span>{label}</span>
          <span className="source-line">{src}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * @summary The "Find my neighborhood" service: four one-tap questions (Figma 02v4 · Service,
 *   Dec 5) and, since brief 12, a fifth step for the visitor's own words.
 * Syntax: one component with a step index; AnimatePresence slides between questions; a timer ref
 *   holds the short pause before moving on so it can be cancelled.
 * Logic: one tap per question. A single-choice card shows its selected state for 0.3s, then the
 *   next question slides in; there is no Next button. Budget offers six amounts or a typed one
 *   (Enter or the arrow). Priorities allow two picks: the second pick finishes, and after one pick
 *   "Show my homes" appears. Back sits beside the question number on questions 2–4 and keeps every
 *   answer; tapping the answer that is already selected simply moves on. Finishing writes area,
 *   budget and beds into App preferences (move-in date now lives in Explore filters) and opens
 *   Explore. Esc closes.
 *   Step 5 (Ved, Dec 7; changes Siyu's survey, so it needs her review): questions 1 to 4 still
 *   move on by themselves; step 5 does not. It has a labelled multi-line box (500 characters,
 *   with a count), "Finish" and "Skip" side by side so skipping is as easy as answering. After
 *   Finish, NestQ shows what it understood as a list the visitor can trim, and only "Use these"
 *   applies it. The words are the same persona paragraph the panel edits: one value, pre-filled
 *   here when it exists. Sizes of the new step are provisional (no Figma frame).
 * Connection: opened by HomeStory; finishes with context.navigate("explore"). Styles: redesign.css §6
 *   and .flow-words in redesign-pages.css. Words: src/data/persona.ts (understandWords, recordSignal).
 */
// 20000 = no upper limit ("$5,000+"), the same value Explore uses for "Any rent".
const budgetPresets = [1500, 2000, 2500, 3000, 4000, 20000];
const bedOptions = [
  [0, "Studio or any"],
  [1, "1 bedroom +"],
  [2, "2 bedrooms +"],
  [3, "3 bedrooms +"],
] as const;
function ServiceFlow({ context, onClose }: { context: DemoContext; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [a, setA] = useState<ServiceAnswers>(
    readAnswers() ?? {
      area: "All areas",
      budget: context.preferences.budget,
      beds: context.preferences.beds,
      moveIn: context.preferences.moveIn,
      priorities: [],
    },
  );
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");
  const pause = useRef<number | null>(null);
  const total = 5;
  // Step 5: the visitor's own words (pre-filled with the saved paragraph), and, after Finish,
  // a throwaway persona holding only what was understood from them, until the visitor confirms.
  const [words, setWords] = useState(() => getPersona().paragraph ?? "");
  const [understood, setUnderstood] = useState<Persona | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  /**
   * Syntax: an effect with an empty dependency list; the function it returns runs once, when
   *   the survey closes. `pause.current` is the id of the 300 ms timer set by pick().
   * Logic: the timer used to be cleared in the Escape-key effect above, whose dependency
   *   `onClose` is a new function on every render of the home page. Any re-render of the home
   *   page inside the 300 ms (a live feed, the listings arriving) therefore cancelled the step:
   *   the card stayed selected and the survey did not move on (seen in the Dec 11 site walk at
   *   1280 px, question 1). The timer is now cleared only when the survey itself goes away.
   * Connection: pick() and go() below own the timer; HomeStory passes `onClose` inline.
   */
  useEffect(
    () => () => {
      if (pause.current !== null) window.clearTimeout(pause.current);
    },
    [],
  );
  const go = (d: number) => {
    if (pause.current !== null) window.clearTimeout(pause.current);
    pause.current = null;
    setDir(d);
    setStep((s) => Math.min(Math.max(s + d, 0), total - 1));
  };
  const finish = (answers: ServiceAnswers) => {
    writeAnswers(answers);
    context.updatePreferences({
      area: answers.area,
      budget: answers.budget,
      beds: answers.beds,
      quiet: answers.priorities.includes("quiet"),
    });
    onClose();
    context.navigate("explore");
  };
  /** Syntax: merges a change into the answers, then waits 300ms. Logic: the pause lets the
   *  reader see the selected card before the next question (or Explore) slides in.
   *  Connection: every choice card and the typed budget below. */
  const pick = (patch: Partial<ServiceAnswers>, done = false) => {
    const next = { ...a, ...patch };
    setA(next);
    if (pause.current !== null) window.clearTimeout(pause.current);
    pause.current = window.setTimeout(() => {
      pause.current = null;
      // `done` (the second priority) used to finish; it now moves on to step 5 like the rest.
      void done;
      go(1);
    }, 300);
  };
  /**
   * Syntax: async because reading the words may be a server call; `applySignal` on an empty
   *   persona gives a scratch copy that holds only what the words produced.
   * Logic: Finish with an empty box is the same as Skip, except that clearing a saved paragraph
   *   removes it. Otherwise read the words and show the result for the visitor to check;
   *   nothing is saved yet.
   * Connection: the step 5 form; understandWords() in src/data/persona.ts.
   */
  const readWords = async (e: FormEvent) => {
    e.preventDefault();
    const text = words.trim();
    if (!text) {
      if (getPersona().paragraph) removePersonaItem("paragraph");
      finish(a);
      return;
    }
    const answers = await understandWords(text);
    setUnderstood(applySignal(emptyPersona(), { type: "freeText", text, answers }));
  };
  /**
   * Syntax: turns the scratch persona back into a plain answers object (only fields that are set).
   * Logic: saves the words and the items the visitor kept as things they said. A budget, size
   *   or offered area from the words also replaces the earlier answer to that question, so the
   *   Explore filters and the persona agree on the last thing the visitor said.
   * Connection: "Use these and show homes"; recordSignal() stores the one shared paragraph.
   */
  const applyUnderstood = (u: Persona) => {
    const answers: Record<string, unknown> = { priorities: Object.fromEntries(Object.entries(u.priorities).filter(([, v]) => v > 0)) };
    if (u.budget) answers.budget = u.budget;
    if (u.beds !== null) answers.beds = u.beds;
    if (u.destination) answers.destination = u.destination;
    if (u.destination) answers.commuteMode = u.commuteMode;
    if (u.maxCommuteMin) answers.maxCommuteMin = u.maxCommuteMin;
    if (u.areas.length) answers.areas = u.areas;
    recordSignal({ type: "freeText", text: words.trim(), answers });
    const area = u.areas.find((name) => interfaceAreaNames.includes(name));
    finish({ ...a, budget: u.budget ?? a.budget, beds: u.beds ?? a.beds, area: area ?? a.area });
  };
  /** Syntax: up to two ids; a third tap replaces the oldest. Logic: the second pick finishes. */
  const toggle = (id: string) => {
    const has = a.priorities.includes(id);
    const priorities = has ? a.priorities.filter((p) => p !== id) : [...a.priorities, id].slice(-2);
    if (!has && priorities.length === 2) pick({ priorities }, true);
    else setA({ ...a, priorities });
  };
  /** Syntax: strips "$" and commas, then Number(). Logic: accept $500–$20,000, else explain. */
  const submitTyped = (e: FormEvent) => {
    e.preventDefault();
    const n = Math.round(Number(typed.replace(/[$,\s]/g, "")));
    if (!typed.trim() || !Number.isFinite(n) || n < 500 || n > 20000) {
      setTypedError("Enter a monthly amount between $500 and $20,000, like 2,750.");
      return;
    }
    setTypedError("");
    pick({ budget: n });
  };
  return (
    <div className="service-flow" role="dialog" aria-modal="true" aria-label="Find my neighborhood">
      <div className="flow-header">
        {/* Dec 8 (Ved's review, item 3): the survey header shows the logo as everywhere else, "nest" + the
            nest mark as the Q, instead of the lower-case word "nestq". Syntax: one label for screen readers
            ("NestQ"); the word and the mark are hidden from them. Connection: .flow-logo in redesign.css;
            public/brand/nestq-mark.svg (same mark as the nav and posters). */}
        <span className="flow-logo" role="img" aria-label="NestQ">
          <span aria-hidden="true">nest</span>
          <img src={import.meta.env.BASE_URL + "brand/nestq-mark.svg"} alt="" aria-hidden="true" width={22} height={25} />
        </span>
        <div className="flow-progress" aria-hidden="true">
          <span style={{ width: ((step + 1) / total) * 100 + "%" }} />
        </div>
        <button className="text-link supporting-text" onClick={onClose}>Close</button>
      </div>
      <div className="flow-body">
        {/* Syntax: AnimatePresence keeps the old question until its exit finishes.
            Logic: questions slide 24px in the direction of travel. Connection: presets.step. */}
        <AnimatePresence mode="wait" custom={dir}>
        <motion.div
          key={step}
          className="flow-question"
          custom={dir}
          variants={stepMotion}
          initial="enter"
          animate="center"
          exit="exit"
        >
          {/* Syntax: a row above the title. Logic: Back (questions 2–4) and the question number
              sit together where the eye already is, instead of a footer bar.
              Connection: go(-1); .flow-meta in redesign.css §6. */}
          <div className="flow-meta">
            {step > 0 && (
              <button className="btn btn-secondary flow-back" onClick={() => (understood ? setUnderstood(null) : go(-1))}>
                ← Back
              </button>
            )}
            <p className="eyebrow">Question {step + 1} of {total}</p>
          </div>
          {step === 0 && (
            <>
              <h2 className="section-title">Where would you like to live?</h2>
              <p className="supporting-text">Not sure is fine. We'll show all five areas.</p>
              <div className="choice-grid">
                {/* Syntax: the five names come from interfaceAreas (src/data/pilotAreas.ts).
                    Logic: question 1 offers exactly the areas the rest of the interface supports.
                    Connection: the answer becomes preferences.area through context.updatePreferences. */}
                {[...interfaceAreaNames, "All areas"].map((name) => (
                  <button
                    key={name}
                    className="choice-card"
                    aria-pressed={a.area === name}
                    onClick={() => pick({ area: name })}
                  >
                    <strong>{name === "All areas" ? "Not sure yet" : name}</strong>
                    <span>
                      {name === "All areas"
                        ? "Show me every area."
                        : areaHint[name] ?? areaProfile(name).vibe}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 1 && (
            <>
              {/* Syntax: <Emoji> is a decorative <img alt="">, so the heading's name stays the words.
                  Logic (Dec 7 emoji map, rows 1–5): each question gets one 28 px Fluent icon that
                  names its topic. Connection: .flow-title in redesign-pages.css; Figma 883:159. */}
              <h2 className="section-title flow-title"><Emoji name="money_bag" size={28} />What can you pay each month?</h2>
              {/* Dec 7: said "Your share of the rent", but Explore filters on the whole home's rent
                  (the price on every card). The line now says what the filter does. */}
              <p className="supporting-text">The whole home's rent, before utilities. Sharing? Add your shares together.</p>
              <div className="choice-grid choice-pair">
                {budgetPresets.map((v) => (
                  <button
                    key={v}
                    className="choice-card choice-compact"
                    aria-pressed={v === 20000 ? a.budget >= 5000 : a.budget === v}
                    onClick={() => pick({ budget: v })}
                  >
                    <strong>{v === 20000 ? "$5,000+" : "Up to $" + v.toLocaleString()}</strong>
                  </button>
                ))}
              </div>
              {/* Syntax: a <form> so Enter submits. Logic: for amounts between the presets.
                  Connection: submitTyped(); .flow-amount in redesign.css §6. */}
              <form className="flow-amount" onSubmit={submitTyped}>
                <span aria-hidden="true">$</span>
                <input
                  inputMode="numeric"
                  aria-label="Or type a monthly amount"
                  placeholder="Other amount, like 2,750"
                  value={typed}
                  onChange={(e) => {
                    setTyped(e.target.value);
                    setTypedError("");
                  }}
                />
                <button className="flow-amount-go" aria-label="Use this amount">→</button>
              </form>
              {typedError && <p className="form-error" role="alert">{typedError}</p>}
            </>
          )}
          {step === 2 && (
            <>
              <h2 className="section-title flow-title"><Emoji name="bed" size={28} />How many bedrooms?</h2>
              <p className="supporting-text">Pick the smallest size that works.</p>
              <div className="choice-grid choice-pair">
                {bedOptions.map(([n, label]) => (
                  <button
                    key={n}
                    className="choice-card choice-compact"
                    aria-pressed={a.beds === n}
                    onClick={() => pick({ beds: n })}
                  >
                    <strong>{label}</strong>
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <h2 className="section-title">What matters most to you?</h2>
              <p className="supporting-text">Pick up to two. We'll point you to what helps.</p>
              <div className="choice-grid">
                {priorityOptions.map((p) => (
                  <button
                    key={p.id}
                    className="choice-card"
                    aria-pressed={a.priorities.includes(p.id)}
                    onClick={() => toggle(p.id)}
                  >
                    <strong><Emoji name={p.icon} size={20} />{p.label}</strong>
                    <span>{p.hint}</span>
                  </button>
                ))}
              </div>
              {/* Syntax: shown after the first pick. Logic: for people who care about one thing;
                  a second pick finishes on its own. Connection: finish(). */}
              <div className="flow-finish">
                {a.priorities.length === 1 ? (
                  <>
                    <button className="btn btn-primary" onClick={() => go(1)}>
                      Continue
                    </button>
                    <span className="supporting-text">or pick one more</span>
                  </>
                ) : a.priorities.length === 0 ? (
                  <button className="text-link" onClick={() => go(1)}>
                    Skip this question
                  </button>
                ) : null}
              </div>
            </>
          )}
          {/* Section: step 5, the visitor's own words (brief 12; Ved, Dec 7).
              Syntax: a <form> with a visible <label> bound to the textarea; the hint and the
                count sit under it and are tied to it with aria-describedby. Enter adds a line;
                the buttons submit or skip.
              Logic: optional. Finish and Skip are the same size, side by side. The box never
                shows an error: empty is allowed and the length is capped by the control.
              Connection: readWords() above; .flow-words in redesign-pages.css. */}
          {step === 4 && !understood && (
            <form className="flow-words" onSubmit={readWords}>
              <h2 className="section-title flow-title"><Emoji name="speech_balloon" size={28} />Anything else, in your own words?</h2>
              <label htmlFor="flow-words-box">What you're looking for</label>
              <textarea
                id="flow-words-box"
                rows={4}
                maxLength={WORDS_MAX}
                value={words}
                aria-describedby="flow-words-hint flow-words-count"
                onChange={(e) => setWords(e.target.value)}
              />
              <div className="flow-words-meta">
                <p id="flow-words-hint" className="supporting-text">For example: quiet 2 bed near BU under $2,800. Leave out your name and address.</p>
                <p id="flow-words-count" className="supporting-text">{words.length} / {WORDS_MAX}</p>
              </div>
              <div className="flow-finish">
                <button className="btn btn-primary">Finish</button>
                <button type="button" className="btn btn-secondary" onClick={() => finish(a)}>Skip</button>
              </div>
            </form>
          )}
          {/* Section: what NestQ understood, before it is applied.
              Syntax: personaItems() turns the scratch persona into labelled rows; Remove edits
                only the scratch copy. Logic: the visitor sees and can trim the result first;
                "Use these" saves it, "Edit my words" goes back to the box with the text intact.
                When nothing was understood the words are still kept and the visitor is told so.
              Connection: applyUnderstood() above; the same rows appear later in PersonaPanel.tsx. */}
          {step === 4 && understood && (
            <div className="flow-words" role="group" aria-labelledby="flow-understood-title">
              <h2 id="flow-understood-title" className="section-title flow-title"><NestqBird size={32} />Here's what NestQ understood</h2>
              {personaItems(understood, new Date().toISOString()).length > 0 ? (
                <>
                  <p className="supporting-text">Remove anything that's wrong. You can change these later.</p>
                  <ul className="persona-items">
                    {personaItems(understood, new Date().toISOString()).map((item) => (
                      <li key={item.key}>
                        <div><strong>{item.label}</strong></div>
                        <button className="text-link" aria-label={"Remove " + item.label} onClick={() => setUnderstood(removeItem(understood, item.key))}>Remove</button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="supporting-text">We couldn't pick out a budget, size, place or priority. Your words are still saved with your answers.</p>
              )}
              <div className="flow-finish">
                <button className="btn btn-primary" onClick={() => applyUnderstood(understood)}>
                  {personaItems(understood, new Date().toISOString()).length > 0 ? "Use these and show homes" : "Show my homes"}
                </button>
                <button className="btn btn-secondary" onClick={() => setUnderstood(null)}>Edit my words</button>
              </div>
            </div>
          )}
        </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * @summary The box at the top of Explore that says it was set up from your answers.
 * Syntax: returns null without saved answers; chips are buttons that remove one answer.
 * Logic: one sentence (count, area, budget, size), removable chips, "Edit answers", and one
 *   follow-up link chosen by the priorities. Removing a chip updates both the saved answers and
 *   App preferences, so the list below re-filters at once.
 * Connection: rendered at the top of Explore() in screens.tsx; count from context.visible.
 */
export function ServiceSummary({ context }: { context: DemoContext }) {
  const [a, setA] = useState<ServiceAnswers | null>(() => readAnswers());
  /* Syntax: effect on mount. Logic: App preferences live in memory and reset on reload, while
     the answers are saved; this puts the saved answers back so the list matches the sentence.
     Connection: context.updatePreferences (App.tsx). */
  useEffect(() => {
    if (!a) return;
    const p = context.preferences;
    if (p.area !== a.area || p.budget !== a.budget || p.beds !== a.beds)
      context.updatePreferences({ area: a.area, budget: a.budget, beds: a.beds, quiet: a.priorities.includes("quiet") });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /* Syntax: effect with cleanup. Logic: the persona panel can change the saved answers while
     this box is on screen; read them again when it says so. Connection: patchAnswers() above. */
  useEffect(() => {
    const reread = () => setA(readAnswers());
    window.addEventListener("nestq-answers", reread);
    return () => window.removeEventListener("nestq-answers", reread);
  }, []);
  if (!a) return null;
  const update = (next: ServiceAnswers) => {
    setA(next);
    writeAnswers(next);
    context.updatePreferences({
      area: next.area,
      budget: next.budget,
      beds: next.beds,
      quiet: next.priorities.includes("quiet"),
    });
  };
  const chips: { label: string; clear: () => void }[] = [];
  if (a.area !== "All areas") chips.push({ label: a.area, clear: () => update({ ...a, area: "All areas" }) });
  if (a.budget < 5000) chips.push({ label: "Up to $" + a.budget.toLocaleString(), clear: () => update({ ...a, budget: 20000 }) });
  if (a.beds > 0) chips.push({ label: a.beds + "+ beds", clear: () => update({ ...a, beds: 0 }) });
  for (const p of a.priorities) {
    const o = priorityOptions.find((x) => x.id === p);
    if (o) chips.push({ label: o.label, clear: () => update({ ...a, priorities: a.priorities.filter((x) => x !== p) }) });
  }
  const tip = a.priorities.includes("landlord")
    ? { text: "You care about landlords.", link: "Check a building's records", go: "landlords" as const }
    : a.priorities.includes("quiet") || a.priorities.includes("campus")
      ? { text: a.priorities.includes("quiet") ? "You chose quiet streets." : "You want to be close to campus.", link: "See how " + (a.area === "All areas" ? "each area" : a.area) + " feels day to day", go: "neighborhoods" as const }
      : null;
  return (
    <>
      {/* v4.1: the eyebrow became a Fluent house icon; the card uses the cream status style. */}
      <section className="answer-summary nq-status" aria-label="Based on your answers">
        <Emoji name="house" size={40} />
        <div className="nq-status-body">
          <h2>
            {/* Logic: the same rule as the Explore status card: name the full total and every
                filter that hides homes, or give the plain total.
                Connection: countTail() in src/data/demo.ts. */}
            <CountUp value={context.visible.length} />
            {countTail(context.homes, context.preferences)}
          </h2>
          {/* Logic (brief 14 §B4): the same "these are real, and from when" line as the Explore
              count card; never shown for sample homes. Connection: realListingsLine in demo.ts. */}
          {!context.examples && (
            <p className="supporting-text">
              <strong className="real-note" title={listingsSource || undefined}>{realListingsLine}</strong>
            </p>
          )}
          {chips.length > 0 && (
            <ul className="answer-chips">
              <AnimatePresence initial={false}>
              {chips.map((c) => (
                <motion.li
                  key={c.label}
                  layout
                  transition={layoutSoft}
                  exit={{ opacity: 0, scale: 0.9 }}
                >
                  <button className="info-tag info-tag-removable" onClick={c.clear} aria-label={"Remove " + c.label}>
                    {c.label} <span aria-hidden="true">×</span>
                  </button>
                </motion.li>
              ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
        {/* Syntax: two actions stacked. Logic (brief 12): the second opens the persona panel,
            which shows these answers together with what NestQ guessed from browsing.
            Connection: context.openPersona → PersonaPanel.tsx. */}
        <div className="answer-actions">
          <button className="btn btn-secondary" onClick={() => reopenService(context.navigate)}>
            Edit answers
          </button>
          <button className="text-link" onClick={context.openPersona}>See what NestQ thinks you want</button>
        </div>
      </section>
      {tip && (
        <p className="answer-tip">
          <span className="supporting-text">{tip.text}</span>{" "}
          <button className="text-link" onClick={() => context.navigate(tip.go)}>
            {tip.link} →
          </button>
        </p>
      )}
    </>
  );
}
