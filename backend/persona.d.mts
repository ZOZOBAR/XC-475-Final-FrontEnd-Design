/**
 * @summary Types for backend/persona.mjs as imported by the website (src/data/persona.ts).
 * Syntax: a `.d.mts` file next to the module; `Record<string, number>` holds the 0/1/2 priorities.
 * Logic: the persona is what a renter told us; a review is sentences built from it and one
 *   listing's evidence. Evidence is typed loosely here because src/data/listingEvidence.ts owns
 *   that shape.
 * Connection: keep in step with backend/persona.mjs.
 */
export type Persona = {
  schemaVersion: number;
  budget: number | null;
  beds: number | null;
  destination: string | null;
  commuteMode: "walk" | "bike";
  maxCommuteMin: number | null;
  areas: string[];
  moveIn: string | null;
  priorities: Record<string, number>;
  signals: { type: string; key: string | null; at: string | null }[];
  events: PersonaEvent[];
  dismissed: string[];
  paragraph: string | null;
};
export type PersonaEventType = "open" | "shortlist" | "unshortlist" | "compare" | "dwell" | "mapArea" | "hover";
export type PersonaEvent = { type: PersonaEventType; listingId: string | null; area: string | null; beds: number | null; rent: number | null; seconds?: number | null; at: string };
export type PersonaFacts = {
  stated: Record<string, unknown>;
  shortlist: string[];
  guesses: { area: string | null; beds: number | null; budget: number | null };
  topPriorities: string[];
};
export type PersonaItem = { key: string; label: string; source: "said" | "guessed"; because: string };
export type PersonaSignal =
  | { type: "survey"; answers: Record<string, unknown>; at?: string }
  | { type: "filter"; key: string; value: unknown; at?: string }
  | { type: "freeText"; text: string; answers?: Record<string, unknown>; at?: string }
  | { type: "reset" };
export type ReviewFit = { topic: string; verdict: "match" | "mismatch" | "mixed" | "unknown"; text: string; source: string | null };
export type Review = {
  headline: string;
  basedOn: string[];
  fits: ReviewFit[];
  basics: { topic: string; state: string; text: string }[];
  unknowns: string[];
  questions: string[];
  disclaimer: string;
  generatedBy: "rules";
  schemaVersion: number;
};
export const DESTINATIONS: Record<string, string>;
export const PRIORITIES: string[];
export const DISCLAIMER: string;
export function emptyPersona(): Persona;
export function parseFreeText(text: string): Partial<Persona>;
export function applySignal(persona: Persona, signal: PersonaSignal): Persona;
export function describePersona(persona: Persona): string[];
export function explainListing(evidence: unknown): Review["basics"];
export function plainDates(text: string): string;
export function reviewListing(persona: Persona | null, evidence: unknown): Review;
/** Brief 13 PR 3: the rule-written questions to ask before touring (open violations first). */
export function tourQuestions(evidence: unknown, openViolations: number): string[];
export function buildModelPacket(persona: Persona | null, evidence: unknown): { system: string; user: string; packet: unknown; fallback: Review };
export const POINTS: Record<string, number>;
export const POINT_RULES: { halfLifeDays: number; guessMinPoints: number; guessMinShare: number; budgetStep: number; budgetChange: number; maxEvents: number; dwellSeconds: number[] };
export const EVENT_TYPES: string[];
export function cleanEvent(raw: unknown): PersonaEvent | null;
export function applyEvent(persona: Persona, raw: Partial<PersonaEvent> & { type: string }): Persona;
export function eventPoints(event: PersonaEvent, now: string): number;
export function personaFacts(persona: Persona | null, now: string): PersonaFacts;
export function meaningfulChange(before: PersonaFacts, after: PersonaFacts): string[];
export function personaItems(persona: Persona | null, now: string): PersonaItem[];
export function removeItem(persona: Persona, key: string): Persona;
export function cleanPersona(raw: unknown): Persona;
