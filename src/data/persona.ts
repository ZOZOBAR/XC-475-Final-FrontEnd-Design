import { applySignal, buildModelPacket, emptyPersona, reviewListing, type Persona, type PersonaSignal, type Review } from "../../backend/persona.mjs";
import type { Preferences } from "./demo";
import type { ListingEvidence } from "./listingEvidence";

/**
 * @summary Keeps the visitor's persona in the browser and produces the personalised review.
 * Syntax: `localStorage` access is wrapped in try/catch (private windows and some embeds throw);
 *   a module-level variable holds the live persona so a storage failure only loses persistence.
 * Logic: every survey answer, filter change or typed sentence is passed to recordSignal(), which
 *   updates the persona with backend/persona.mjs and saves it. reviewFor() compares the persona
 *   with one listing's evidence and returns sentences written by rules (no model call, nothing
 *   invented). There are no accounts yet, so the persona stays on this device; clearPersona()
 *   removes it.
 * Connection: App.tsx calls syncPreferences() whenever the Explore filters change, so browsing
 *   already builds the persona. The review panel UI (Siyu) calls reviewFor(home.evidence).
 *   modelPacketFor() is what a future model endpoint would receive.
 */
const KEY = "nestq.persona.v1";
let current: Persona | null = null;
function read(): Persona {
  if (current) return current;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && (parsed as Persona).schemaVersion === 1 && typeof (parsed as Persona).priorities === "object") current = { ...emptyPersona(), ...(parsed as Persona) };
  } catch {
    /* storage unavailable or corrupt: start blank */
  }
  return (current ??= emptyPersona());
}
function write(p: Persona) {
  current = p;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* keep the in-memory copy */
  }
}
export const getPersona = (): Persona => read();
export function recordSignal(signal: PersonaSignal): Persona {
  const next = applySignal(read(), { ...signal, at: new Date().toISOString() } as PersonaSignal);
  write(next);
  return next;
}
export function clearPersona(): Persona {
  write(emptyPersona());
  return read();
}
/**
 * @summary Mirrors the Explore filters the visitor actually CHANGED into the persona.
 * Syntax: Preferences is the app's filter state ({ budget, commute, area, quiet, beds, moveIn });
 *   `defaults` is its untouched starting value.
 * Logic: a filter still at its default was never chosen by the visitor, so it is not recorded as
 *   something they "said" (the review would otherwise claim "you wanted quiet" to everyone).
 *   "All areas" clears the area; the bedroom filter is a minimum, so 0 means no preference.
 * Connection: App.tsx effect on `preferences`.
 */
export function syncPreferences(prefs: Preferences, defaults: Preferences): Persona {
  const answers: Record<string, unknown> = { area: prefs.area === "All areas" ? "any" : prefs.area };
  if (prefs.budget !== defaults.budget) answers.budget = prefs.budget;
  if (prefs.beds !== defaults.beds) answers.beds = prefs.beds > 0 ? prefs.beds : null;
  if (prefs.commute !== defaults.commute) answers.maxCommuteMin = prefs.commute;
  if (prefs.quiet !== defaults.quiet) answers.quiet = prefs.quiet;
  if (prefs.moveIn) answers.moveIn = prefs.moveIn;
  return recordSignal({ type: "survey", answers });
}
export const reviewFor = (evidence: ListingEvidence): Review => reviewListing(read(), evidence);
export const modelPacketFor = (evidence: ListingEvidence) => buildModelPacket(read(), evidence);
