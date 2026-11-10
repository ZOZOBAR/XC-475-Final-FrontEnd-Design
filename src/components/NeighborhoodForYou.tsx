import { useState } from "react";
import { areaProfile } from "../data/evidence";
import { filterHomes, money, type Home, type Preferences } from "../data/demo";
import { AreaPersonality } from "./AreaPersonality";
import "./NeighborhoodForYou.css";
/**
 * @summary "Your neighborhood edit": the editorial, preference-aware section of the Neighborhoods page.
 * Syntax: a `Record<string, string[]>` holds hand-written viewing questions per area, with a
 *   generic fallback list via `??`.
 * Logic: everything here is illustrative copy plus the user's own preferences; it shows no
 *   measured fit score, live rent or availability, and says so on screen.
 * Connection: imported by src/evidenceScreens.tsx (Neighborhoods screen), below NeighborhoodBackend.
 */
const questions: Record<string, string[]> = {
  Allston: [
    "What does this street sound like after 10 pm?",
    "Which utilities are shared, and how are they billed?",
    "Is there a quiet place in the unit for study calls?",
  ],
  Brookline: [
    "Which Brookline municipal records cover this address?",
    "What is the full move-in cost, beyond monthly rent?",
    "Can I try the actual door-to-campus trip at class time?",
  ],
  Fenway: [
    "What changes on event nights on this particular street?",
    "Which windows face the street, and what can I hear?",
    "Where would I do groceries during a normal week?",
  ],
  Brighton: [
    "What does the route to my first class really involve?",
    "What are winter heating costs for this unit?",
    "How far are my everyday errands from this door?",
  ],
};
/**
 * @summary Renders area tags, preference tiles and three tabbed "lenses" for one area.
 * Syntax: `useState` holds the active lens; a nested ternary picks which notebook panel renders.
 * Logic: read the area profile (src/data/evidence.ts), count homes passing filterHomes() for this
 *   area, and show routine / budget / viewing-question panels. "See your matches" calls onExplore.
 * Connection: evidenceScreens.tsx passes area, preferences, homes and an onExplore that navigates
 *   to Explore; it is keyed by area so the lens resets when the area changes.
 */
export function NeighborhoodForYou({
  area,
  preferences,
  homes,
  onExplore,
}: {
  area: string;
  preferences: Preferences;
  homes: Home[];
  onExplore: () => void;
}) {
  const [lens, setLens] = useState("Your routine");
  const profile = areaProfile(area);
  const matches = filterHomes(homes, { ...preferences, area });
  const prompts = questions[area] ?? [
    "Which official sources cover this address?",
    "Can I test my actual daily route?",
    "What is included in the total monthly cost?",
  ];
  const lenses = ["Your routine", "Your budget", "Before you sign"];
  return (
    <section
      className={"neighborhood-edit theme-" + profile.theme}
      aria-label={area + " for you"}
    >
      <div className="edit-heading">
        <span className="mono">
          YOUR NEIGHBORHOOD EDIT / {area.toUpperCase()}
        </span>
        <span className="edit-sticker">make it yours ✳</span>
      </div>
      <AreaPersonality area={area} />
      <div className="edit-tags">
        {profile.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
        <span className="edit-hypothesis">
          Editorial ideas to explore · not measured fit
        </span>
      </div>
      <div className="preference-tiles">
        <article>
          <span>Your rent ceiling</span>
          <strong>
            {money(preferences.budget)}
            <small>/mo</small>
          </strong>
          <p>Current asking rents still need a listing feed.</p>
        </article>
        <article>
          <span>Your space</span>
          <strong>
            {preferences.beds
              ? preferences.beds + "+ bedrooms"
              : "Room to choose"}
          </strong>
          <p>
            {preferences.moveIn
              ? "Planning for " + preferences.moveIn
              : "Move-in date is yours to set."}
          </p>
        </article>
        <article>
          <span>Your everyday goal</span>
          <strong>
            {preferences.quiet ? "A quieter rhythm" : "Flexible on sound"}
          </strong>
          <p>
            {preferences.commute}-minute commute goal · actual route unverified.
          </p>
        </article>
      </div>
      <div className="edit-lenses" aria-label="Your neighborhood focus">
        {lenses.map((l) => (
          <button key={l} aria-pressed={lens === l} onClick={() => setLens(l)}>
            {l}
          </button>
        ))}
      </div>
      <div className="edit-notebook" aria-live="polite">
        {lens === "Your routine" ? (
          <>
            <span className="mono">PICTURE A NORMAL TUESDAY</span>
            <h3>{profile.routine}</h3>
            <p>
              {preferences.quiet
                ? "You asked for quieter evenings. Check sound at the exact unit and time you would be home."
                : "You have not required quieter evenings. Visit the street and decide what sound levels work for you."}{" "}
              {profile.caution}
            </p>
          </>
        ) : lens === "Your budget" ? (
          <>
            <span className="mono">THE NUMBERS, IN CONTEXT</span>
            <h3>
              {matches.length
                ? matches.length +
                  (homes.some((h) => h.listing) ? " snapshot " : " sample ") +
                  (matches.length === 1 ? "home fits" : "homes fit") +
                  " your filters."
                : "No snapshot examples fit these filters."}
            </h3>
            <p>
              {homes.some((h) => h.listing)
                ? "These are dated MAPC listing records"
                : "These are illustrative home cards"}
              , not live availability or a neighborhood affordability score. Ask
              about deposits, utilities and every recurring charge.
            </p>
            <button onClick={onExplore}>See your matches ↗</button>
          </>
        ) : (
          <>
            <span className="mono">TAKE THESE TO A VIEWING</span>
            <h3>A few questions worth asking.</h3>
            <ol>
              {prompts.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}
