import { useSyncExternalStore } from "react";
import { applyEvent, applySignal, buildModelPacket, emptyPersona, parseFreeText, removeItem, reviewListing, type Persona, type PersonaEvent, type PersonaSignal, type Review } from "../../backend/persona.mjs";
import { queueEvent, queuePersona, readParagraph } from "./aiApi";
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
const listeners = new Set<() => void>();
function write(p: Persona) {
  current = p;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* keep the in-memory copy */
  }
  for (const listener of listeners) listener();
}
export const getPersona = (): Persona => read();
/**
 * @summary Lets a React component re-render whenever the persona changes.
 * Syntax: `useSyncExternalStore(subscribe, getSnapshot)` is React's hook for state kept outside
 *   React; `subscribe` returns its own unsubscribe function.
 * Logic: the persona is one module-level object replaced on every change, so the object itself
 *   is the snapshot. Connection: src/components/PersonaPanel.tsx.
 */
export function usePersona(): Persona {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, read);
}
export function recordSignal(signal: PersonaSignal): Persona {
  const before = read();
  const next = applySignal(before, { ...signal, at: new Date().toISOString() } as PersonaSignal);
  if (next === before) return before;
  write(next);
  queuePersona(next);
  return next;
}
/**
 * @summary Records one thing the visitor did (opened, saved, compared, read for a while).
 * Syntax: the event is stamped with the current time here; applyEvent() returns the same object
 *   when the event was not usable or was a repeat, and then nothing is written or sent.
 * Logic: activity is worth points (backend/persona.mjs POINTS) that are worked out when the
 *   persona is read. Connection: App.tsx and NeighborhoodsPage.tsx call this.
 */
export function recordEvent(event: Omit<PersonaEvent, "at">): Persona {
  const before = read();
  const next = applyEvent(before, { ...event, at: new Date().toISOString() });
  if (next === before) return before;
  write(next);
  queueEvent(next.events[next.events.length - 1]);
  return next;
}
/** Syntax: `key` is an item key from personaItems(). Logic: removes one stated answer or
 * dismisses one guess. Connection: PersonaPanel.tsx "Remove" buttons. */
export function removePersonaItem(key: string): Persona {
  const before = read();
  const next = removeItem(before, key);
  if (next === before) return before;
  write(next);
  queuePersona(next);
  return next;
}
export function clearPersona(): Persona {
  write(emptyPersona());
  queuePersona(read());
  synced = null;
  return read();
}
/**
 * @summary Mirrors the Explore filters the visitor actually CHANGED into the persona.
 * Syntax: Preferences is the app's filter state ({ budget, commute, area, quiet, beds, moveIn });
 *   `defaults` is its untouched starting value; `synced` remembers the filters last mirrored.
 * Logic: only a filter whose value changed since the last call is recorded. A filter still at
 *   its default was never chosen by the visitor, so it is not something they "said"; a filter
 *   put back to its default clears that answer. Comparing with the last call (not with the
 *   defaults every time) matters since brief 12: answers can now also come from the visitor's
 *   paragraph, and re-sending every filter on each change used to wipe those. "All areas" clears
 *   the area; "Any rent" (20,000) is no budget; the bedroom filter is a minimum, so 0 means no
 *   preference.
 * Connection: App.tsx effect on `preferences`.
 */
let synced: Preferences | null = null;
export function syncPreferences(prefs: Preferences, defaults: Preferences): Persona {
  const last = synced ?? defaults;
  synced = prefs;
  const answers: Record<string, unknown> = {};
  if (prefs.area !== last.area) answers.area = prefs.area === "All areas" ? "any" : prefs.area;
  if (prefs.budget !== last.budget) answers.budget = prefs.budget === defaults.budget || prefs.budget >= 20000 ? null : prefs.budget;
  if (prefs.beds !== last.beds) answers.beds = prefs.beds > 0 && prefs.beds !== defaults.beds ? prefs.beds : null;
  if (prefs.commute !== last.commute) answers.maxCommuteMin = prefs.commute === defaults.commute ? null : prefs.commute;
  if (prefs.quiet !== last.quiet) answers.quiet = prefs.quiet;
  if (prefs.moveIn !== last.moveIn) answers.moveIn = prefs.moveIn;
  if (!Object.keys(answers).length) return read();
  return recordSignal({ type: "survey", answers });
}
/**
 * @summary Reads a visitor's own words into answers, without saving anything.
 * Syntax: async so the reader can be a server call; returns the fields that were understood.
 * Logic: a checked model reading when the new API is on; otherwise, or on any failure, the
 *   rules in backend/persona.mjs. Nothing is stored until the visitor confirms (see the
 *   survey's fifth step).
 * Connection: ServiceFlow step 5 in src/HomeStory.tsx; PersonaPanel.tsx.
 */
export async function understandWords(text: string): Promise<Record<string, unknown>> {
  // Brief 12, PR 3: when the new API is on, a model reads the words and the server checks the
  // result (POST /api/ai/paragraph). Off, unreachable or refused: the rules read them here.
  const reading = await readParagraph(text);
  return reading ? reading.answers : parseFreeText(text);
}
/** One limit for the visitor's own words, shared by the survey's fifth step and the panel. */
export const WORDS_MAX = 500;
export const reviewFor = (evidence: ListingEvidence): Review => reviewListing(read(), evidence);
export const modelPacketFor = (evidence: ListingEvidence) => buildModelPacket(read(), evidence);
