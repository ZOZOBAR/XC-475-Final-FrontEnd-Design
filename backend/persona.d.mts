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
};
export type PersonaSignal =
  | { type: "survey"; answers: Record<string, unknown>; at?: string }
  | { type: "filter"; key: string; value: unknown; at?: string }
  | { type: "freeText"; text: string; at?: string }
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
export function reviewListing(persona: Persona | null, evidence: unknown): Review;
export function buildModelPacket(persona: Persona | null, evidence: unknown): { system: string; user: string; packet: unknown; fallback: Review };
