import { useEffect, useState } from "react";
import type { DemoContext } from "./screens";
import { areaProfile } from "./data/evidence";
import { pilotAreas } from "./data/pilotAreas";
import { AnimatePresence, motion } from "motion/react";
import { step as stepMotion, layoutSoft } from "./motion/presets";
import { Reveal, CountUp } from "./motion/MotionParts";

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
/** Syntax: sets a one-time flag, then navigates home.
 * Logic: Explore's "Edit answers" reopens the service on Home with the saved answers.
 * Connection: HomeStory reads and clears the flag when it mounts. */
export function reopenService(navigate: DemoContext["navigate"]) {
  try {
    localStorage.setItem(openKey, "1");
  } catch {
    /* ignore */
  }
  navigate("landing");
}

const priorityOptions = [
  { id: "campus", label: "Close to campus", hint: "How you'd get to class" },
  { id: "quiet", label: "Quiet streets", hint: "Calmer blocks to sleep and study" },
  { id: "landlord", label: "A reliable landlord", hint: "Repair and heat history" },
  { id: "price", label: "Lower rent", hint: "Stretch the budget further" },
];
const areaHint: Record<string, string> = {
  Fenway: "Campus energy with a park in the middle.",
  "Mission Hill": "Hilltop streets near the medical area.",
};
const photo = (file: string) => import.meta.env.BASE_URL + "civue/photos/" + file;
const slides = [
  { file: "allston-street.webp", caption: "Allston · Commonwealth Ave" },
  { file: "fenway.webp", caption: "Fenway · Saint Stephen St" },
  { file: "brighton.webp", caption: "Brighton · Winship St" },
  { file: "allston-homes.webp", caption: "Allston · homes" },
];

/**
 * @summary Hook: the index of the hero photo, advancing every 6 s unless paused.
 * Syntax: setInterval inside useEffect, cleared on pause/unmount; matchMedia checks motion settings.
 * Logic: people who ask for reduced motion keep the first photo (Figma 01b rule).
 * Connection: HomeStory hero; timings match src/motion/presets.ts `hero`.
 */
function useSlides(count: number, paused: boolean) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (paused || reduce) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % count), 6000);
    return () => window.clearInterval(t);
  }, [count, paused]);
  return [i, setI] as const;
}

/**
 * @summary The Home page: brand story first, one clear way into the service.
 * Syntax: function component; `open` controls the full-screen ServiceFlow overlay.
 * Logic: Hero (one promise, one button) → problems from our interviews → three steps → one
 *   plain note about the data → closing button (Figma 01 · Home, node 674:159).
 * Connection: rendered by Landing() in screens.tsx; finishing ServiceFlow opens Explore.
 */
export function HomeStory({ context }: { context: DemoContext }) {
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [slide, setSlide] = useSlides(slides.length, paused || open);
  useEffect(() => {
    try {
      if (localStorage.getItem(openKey)) {
        localStorage.removeItem(openKey);
        setOpen(true);
      }
    } catch {
      /* ignore */
    }
  }, []);
  const start = () => setOpen(true);
  return (
    <main className="landing-page" aria-label="NestQ home">
      {/* Syntax: stacked <img> layers, only one has .is-on. Logic: cross-fade + slow zoom,
          paused while hovered. Connection: dots below switch slides; captions credit the area. */}
      <section
        className="home-hero"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {slides.map((s, k) => (
          <img
            key={s.file}
            className={"hero-photo" + (k === slide ? " is-on" : "")}
            src={photo(s.file)}
            alt=""
          />
        ))}
        <div className="hero-content">
          <p className="eyebrow">For students moving to Boston</p>
          <h1>Know the neighborhood before you sign the lease.</h1>
          <p className="hero-lead">
            NestQ puts homes, the T and public building records on one map, so
            you can pick the right area first and the right apartment second.
          </p>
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
        <div className="hero-footer">
          <div className="hero-dots" role="tablist" aria-label="Hero photos">
            {slides.map((s, k) => (
              <button
                key={s.file}
                role="tab"
                aria-selected={k === slide}
                aria-label={s.caption}
                onClick={() => setSlide(k)}
              />
            ))}
          </div>
          <span className="hero-caption">{slides[slide].caption}</span>
        </div>
      </section>

      {/* Syntax: three-card grid. Logic: each problem is something participants said in our
          Oct–Nov interviews. Connection: static copy, no data source. */}
      <Reveal>
<section className="home-section">
        <p className="eyebrow">The problem</p>
        <h2 className="section-title">Renting in Boston from far away is guesswork.</h2>
        <div className="problem-grid">
          <article className="problem-card">
            <h3>Which area fits me?</h3>
            <p>Listing sites show apartments, not what living on that street is like.</p>
          </article>
          <article className="problem-card">
            <h3>Is the listing real?</h3>
            <p>Photos and prices don't tell you the condition of the place.</p>
          </article>
          <article className="problem-card">
            <h3>Is the landlord reliable?</h3>
            <p>Repair, heat and pest history is public, but hard to find.</p>
          </article>
        </div>
        <p className="supporting-text section-source">
          From our interviews with students renting in Boston, Oct–Nov 2026.
        </p>
      </section>
</Reveal>

      {/* Syntax: ordered list of three steps. Logic: each step names a real screen, so the
          promise matches the product. Connection: links navigate to those screens. */}
      <Reveal>
<section className="home-section">
        <p className="eyebrow">How NestQ helps</p>
        <h2 className="section-title">Three steps, in the order you decide.</h2>
        <ol className="step-list">
          {[
            ["Pick an area", "See what a weekday feels like in Allston, Brighton, Fenway or Mission Hill.", "See neighborhoods", "neighborhoods", "fenway.webp"],
            ["See homes on the map", "Homes that fit your budget, next to the T and your campus.", "Explore homes", "explore", "allston-homes.webp"],
            ["Check the building", "Read its public records and bring better questions to the tour.", "Check records", "landlords", "brighton.webp"],
          ].map(([h, p, link, go, img], k) => (
            <li key={h}>
              <img src={photo(img)} alt="" />
              <span className="eyebrow">Step {k + 1}</span>
              <h3>{h}</h3>
              <p>{p}</p>
              <button
                className="text-link"
                onClick={() => context.navigate(go as Parameters<DemoContext["navigate"]>[0])}
              >
                {link} →
              </button>
            </li>
          ))}
        </ol>
      </section>
</Reveal>

      {/* Syntax: one tan panel. Logic: the only place on Home that explains the data, in plain
          words. Connection: details stay behind the footer's "Sources & coverage". */}
      <Reveal>
<section className="home-section">
        <div className="data-note">
          <div>
            <h2>What's real here</h2>
            <p>
              Homes are real listings posted in September 2026. They are a dated
              sample, not live availability. Building records come from the City
              of Boston. Photos show the area, not the apartment.
            </p>
          </div>
          <ul>
            {["70 real listings · Sept 2026", "4 areas covered", "City of Boston records", "Area photos, not the unit"].map((x) => (
              <li key={x} className="info-tag">{x}</li>
            ))}
          </ul>
        </div>
      </section>
</Reveal>

      <Reveal>
<section className="home-section home-closing">
        <div className="closing-panel">
          <h2 className="section-title">Ready to find your nest?</h2>
          <p>Four quick questions. Then we show the homes that fit.</p>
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
 * @summary The four-question service: one question per screen, then Explore.
 * Syntax: `step` indexes the questions; `dir` (+1/-1) sets which way the next question slides.
 * Logic: area → budget → bedrooms and move-in → what matters most. Finishing writes area,
 *   budget, beds and move-in into App preferences (they filter Explore) and saves the answers.
 *   "Not sure yet" keeps every area. Esc closes.
 * Connection: opened by HomeStory; finishes with context.navigate("explore"). Figma 02 · Service.
 */
function ServiceFlow({ context, onClose }: { context: DemoContext; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [a, setA] = useState<ServiceAnswers>(
    readAnswers() ?? {
      area: "All areas",
      budget: Math.min(context.preferences.budget, 5000),
      beds: context.preferences.beds,
      moveIn: context.preferences.moveIn,
      priorities: [],
    },
  );
  const total = 4;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const go = (d: number) => {
    setDir(d);
    setStep((s) => s + d);
  };
  const finish = () => {
    writeAnswers(a);
    context.updatePreferences({
      area: a.area,
      budget: a.budget,
      beds: a.beds,
      moveIn: a.moveIn,
      quiet: a.priorities.includes("quiet"),
    });
    onClose();
    context.navigate("explore");
  };
  const toggle = (id: string) =>
    setA((old) => ({
      ...old,
      priorities: old.priorities.includes(id)
        ? old.priorities.filter((p) => p !== id)
        : [...old.priorities, id].slice(-2),
    }));
  return (
    <div className="service-flow" role="dialog" aria-modal="true" aria-label="Find my neighborhood">
      <div className="flow-header">
        <span className="flow-logo">nestq</span>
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
          <p className="eyebrow">Question {step + 1} of {total}</p>
          {step === 0 && (
            <>
              <h2 className="section-title">Where would you like to live?</h2>
              <p className="supporting-text">Not sure is fine. We'll show all four areas.</p>
              <div className="choice-grid">
                {[...pilotAreas.map((p) => p.name), "All areas"].map((name) => (
                  <button
                    key={name}
                    className="choice-card"
                    aria-pressed={a.area === name}
                    onClick={() => setA({ ...a, area: name })}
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
              <h2 className="section-title">What can you pay each month?</h2>
              <p className="supporting-text">Your share of the rent, before utilities.</p>
              <p className="budget-value">Up to ${a.budget.toLocaleString()}</p>
              <input
                className="budget-slider"
                type="range"
                min={1000}
                max={5000}
                step={100}
                value={a.budget}
                aria-label="Monthly budget"
                onChange={(e) => setA({ ...a, budget: Number(e.target.value) })}
              />
              <div className="budget-scale"><span>$1,000</span><span>$5,000+</span></div>
            </>
          )}
          {step === 2 && (
            <>
              <h2 className="section-title">How many bedrooms, and when?</h2>
              <p className="supporting-text">Move-in date is optional.</p>
              <div className="choice-grid choice-row">
                {([[0, "Any"], [1, "1+"], [2, "2+"], [3, "3+"]] as const).map(([n, label]) => (
                  <button
                    key={n}
                    className="choice-card"
                    aria-pressed={a.beds === n}
                    onClick={() => setA({ ...a, beds: n })}
                  >
                    <strong>{label}</strong>
                  </button>
                ))}
              </div>
              <label className="form-field">
                <span>Move-in date (optional)</span>
                <input
                  type="date"
                  value={a.moveIn}
                  onChange={(e) => setA({ ...a, moveIn: e.target.value })}
                />
              </label>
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
                    <strong>{p.label}</strong>
                    <span>{p.hint}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </motion.div>
        </AnimatePresence>
      </div>
      <div className="flow-footer">
        <button
          className="btn btn-secondary"
          onClick={() => (step === 0 ? onClose() : go(-1))}
        >
          Back
        </button>
        <button
          className="btn btn-primary"
          onClick={() => (step === total - 1 ? finish() : go(1))}
        >
          {step === total - 1 ? "Show my homes" : "Next"}
        </button>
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
  const where = a.area === "All areas" ? "all four areas" : a.area;
  const size = a.beds === 0 ? "any size" : a.beds + "+ bedrooms";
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
      <section className="answer-summary" aria-label="Based on your answers">
        <div>
          <p className="eyebrow">Based on your answers</p>
          <h2>
            <CountUp value={context.visible.length} /> homes in {where}
            {a.budget < 5000 ? ", up to $" + a.budget.toLocaleString() : ""}, {size}.
          </h2>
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
        <button className="btn btn-secondary" onClick={() => reopenService(context.navigate)}>
          Edit answers
        </button>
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
