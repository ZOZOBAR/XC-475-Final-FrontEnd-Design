import { useSyncExternalStore } from "react";
import type { ChatHandoff } from "./chat";

/**
 * @summary Whether Ask NestQ is open, and what an AI box asked it to show (brief 13).
 * Syntax: a tiny store outside React: `state` is a plain object replaced on every change, and
 *   `useAssistant()` reads it with useSyncExternalStore, so every component that uses it redraws
 *   when it changes. `seq` goes up with every "Dig deeper", so the same box pressed twice is
 *   still a new request.
 * Logic: an AI box on a page and the Ask NestQ panel are far apart in the tree (the panel is
 *   drawn once by App.tsx, the boxes inside the pages). Instead of passing callbacks through
 *   every page, a box calls digDeeper() here; the panel sees the new seed, opens, puts the box's
 *   full answer into the conversation as NestQ's message and, when the visitor typed a
 *   question in the box, sends it. One conversation, wherever the visitor started it.
 * Connection: src/components/AiBox.tsx calls digDeeper(); src/AiHelper.tsx reads useAssistant()
 *   and calls setAssistantOpen(); src/data/chat.ts useChat().dig() stores the exchange.
 */
export type BoxKind = "review" | "tour" | "compare" | "area";
export type DigSeed = {
  /** The kind of box, as the server knows it: "review" for a listing's review; since PR 3 also
   *  "tour" (listing), "compare" (listingIds) and "area" (area). */
  kind: BoxKind;
  listingId?: string;
  listingIds?: string[];
  area?: string;
  /** What the box showed as its full answer, shown at once while the server confirms it. */
  text: string;
  /** Brief 18 item 3: the short points the box was showing. With a typed `question` they, not
   *  the full answer, are the first message the visitor sees (useChat().dig in chat.ts). */
  points?: string[];
  /** A question typed into the box, sent right after the answer is in place. */
  question?: string;
};
/**
 * @summary The sidebar's size rules (brief 13 part A; Ved, Dec 8).
 * Syntax: plain constants and two small functions. Logic: the docked panel starts at a quarter
 *   of the window, never narrower than 320 px or wider than 560 px, and always leaves the page at
 *   least 800 px (`minPage`): the top bar's links need about 780 px, and below that the page
 *   would reflow into its phone layout, which window-based breakpoints cannot do for a docked
 *   panel. So a window narrower than 1,120 px (800 + 320) does not dock: the panel is a
 *   full-width sheet over the page (`docks()` is false), as on phones.
 * Connection: src/AiHelper.tsx (drag handle, the --assistant-w CSS variable); measured by
 *   tests/assistant-sidebar.spec.ts at 1280, 1440 and 1920.
 */
export const SIDEBAR = Object.freeze({ min: 320, max: 560, share: 0.25, minPage: 800, dockFrom: 1120 });
export const clampWidth = (w: number) => Math.round(Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, w)));
export const defaultWidth = () => clampWidth((typeof window === "undefined" ? 1280 : window.innerWidth) * SIDEBAR.share);
export const docks = () => typeof window !== "undefined" && window.innerWidth >= SIDEBAR.dockFrom;

type State = { open: boolean; seq: number; seed: DigSeed | null; width: number | null; handSeq: number; handoff: ChatHandoff | null };
/* Syntax: try/catch around localStorage (it throws in some private modes). Logic: the visitor's
   last width and whether the panel was open come back on the next visit; `width: null` means
   "never dragged", so the default follows the window. Connection: save() below. */
const KEY = "nestq-assistant";
function load(): Pick<State, "open" | "width"> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { open: saved.open === true, width: typeof saved.width === "number" ? clampWidth(saved.width) : null };
  } catch {
    return { open: false, width: null };
  }
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ open: state.open, width: state.width }));
  } catch {
    /* nothing to do: the panel still works, it just is not remembered */
  }
};
let state: State = { seq: 0, seed: null, handSeq: 0, handoff: null, ...load() };
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};
export function setAssistantOpen(open: boolean) {
  if (open === state.open) return;
  set({ ...state, open });
  save();
}
/** Syntax: `persist` false while dragging (many calls a second), true on release.
 *  Logic: always clamped to the size rules. Connection: the drag handle in src/AiHelper.tsx. */
export function setAssistantWidth(width: number, persist = true) {
  set({ ...state, width: clampWidth(width) });
  if (persist) save();
}
export function digDeeper(seed: DigSeed) {
  set({ ...state, open: true, seq: state.seq + 1, seed });
  save();
}
/**
 * @summary "Continue in sidebar": opens Ask NestQ with a conversation that was started in a card.
 * Syntax: like digDeeper(), a counter (`handSeq`) goes up so the panel sees each request once.
 * Logic (brief 17 A4): the card's chat and the sidebar are far apart in the tree; the card
 *   hands over its conversation id and its messages here, the panel adopts them
 *   (useChat().adopt) and the visitor carries on in the same conversation.
 * Connection: ListingReviewCard.tsx calls it; src/AiHelper.tsx reads `handoff`.
 */
export function continueInSidebar(handoff: ChatHandoff) {
  set({ ...state, open: true, handSeq: state.handSeq + 1, handoff });
  save();
}
export function useAssistant(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
