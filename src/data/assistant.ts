import { useSyncExternalStore } from "react";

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
export type DigSeed = {
  /** The kind of box, as the server knows it: "review" for a listing's review. */
  kind: "review";
  listingId: string;
  /** What the box showed as its full answer, shown at once while the server confirms it. */
  text: string;
  /** A question typed into the box, sent right after the answer is in place. */
  question?: string;
};
type State = { open: boolean; seq: number; seed: DigSeed | null };
let state: State = { open: false, seq: 0, seed: null };
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};
export function setAssistantOpen(open: boolean) {
  if (open !== state.open) set({ ...state, open });
}
export function digDeeper(seed: DigSeed) {
  set({ open: true, seq: state.seq + 1, seed });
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
