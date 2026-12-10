import { useEffect, useRef, useState } from "react";
import { personaFacts } from "../../backend/persona.mjs";
import { askNestq, postDig, type ChatListing, type WebSource } from "./aiApi";
import type { DigSeed } from "./assistant";
import { getPersona } from "./persona";

/**
 * @summary The Ask NestQ conversation: its messages and the one action that asks a question.
 * Syntax: a React hook (`useChat`) plus the types and the fixed sentences it shows. It lives
 *   in its own file because a component file may only export components (fast refresh).
 * Logic: see src/components/HelperChat.tsx, which draws what this holds.
 * Connection: called by src/AiHelper.tsx; talks to POST /api/ai/chat through askNestq().
 */
export const CHAT_MAX = 500;
export type ChatMessage = { id: number; role: "user" | "assistant"; text: string; state: "writing" | "done" | "removed"; listings: ChatListing[]; web?: WebSource[] | null };
export type ChatPage = { screen: string; listingId: string | null; shortlist: string[] };

const REMOVED: Record<string, string> = {
  // Dec 8: "from its records" dropped, because an answer that used the web is checked against its sources too.
  check_failed: "NestQ couldn't confirm every fact in that answer, so it isn't shown. Try asking about one home or one area.",
  model_unavailable: "That answer didn't finish, so it isn't shown. Ask again in a moment.",
  // Dec 8: Anthropic's per-minute limit or an overload (backend/ai-model.mjs errorOutcome).
  busy: "NestQ is busy right now. Try again in a moment.",
};
const UNAVAILABLE: Record<string, string> = {
  visitor_cap: "You've reached today's limit of 80 questions. Chat will be back tomorrow.",
  address_cap: "Chat has reached today's limit on this network. It will be back tomorrow.",
  bad_request: "That question couldn't be sent. Try a shorter one.",
};
const LOOKING: Record<string, string> = { search_listings: "Looking through the listings…", get_listing: "Reading that home's records…", get_area: "Reading the neighbourhood's records…", web_search: "Searching the web…" };

/**
 * @summary The visitor's "Search the web" choice (brief 13 D, Ved: on by default, remembered).
 * Syntax: localStorage keeps a string per site; `try` because storage can be blocked.
 * Logic: only "off" is stored; anything else means on. The choice goes with every question as
 *   `web`, and the server leaves the search tool out when it is false.
 * Connection: HelperChat.tsx draws the switch; useChat() sends the value; backend/ai-chat.mjs.
 */
const WEB_KEY = "nestq-web-search";
export function webSearchOn(): boolean {
  try {
    return window.localStorage.getItem(WEB_KEY) !== "off";
  } catch {
    return true;
  }
}
export function setWebSearchOn(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(WEB_KEY);
    else window.localStorage.setItem(WEB_KEY, "off");
  } catch {
    /* storage blocked: the choice lasts until the page reloads */
  }
}

/** Syntax: a hook returning the chat's state and actions. Logic: one question at a time; the
 * conversation id is a new random id per chat, so "New chat" starts with no history.
 * Connection: AiHelper passes the result to HelperChat. */
export function useChat(page: ChatPage) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [unavailable, setUnavailable] = useState("");
  const conversation = useRef(crypto.randomUUID());
  const nextId = useRef(1);
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  });

  async function ask(question: string) {
    if (busy) return;
    const userId = nextId.current++;
    const answerId = nextId.current++;
    setUnavailable("");
    setBusy(true);
    setStatus("Thinking…");
    setMessages((old) => [...old, { id: userId, role: "user", text: question, state: "done", listings: [] }, { id: answerId, role: "assistant", text: "", state: "writing", listings: [] }]);
    const patch = (change: (m: ChatMessage) => ChatMessage) => setMessages((old) => old.map((m) => (m.id === answerId ? change(m) : m)));
    const persona = getPersona();
    const now = pageRef.current;
    const end = await askNestq(
      { conversationId: conversation.current, message: question, persona, guesses: personaFacts(persona, new Date().toISOString()).guesses, screen: now.screen, listingId: now.listingId, shortlist: now.shortlist, web: webSearchOn() },
      (event) => {
        if (event.type === "tool") setStatus(LOOKING[event.name] ?? "Looking that up…");
        else {
          setStatus("Writing…");
          patch((m) => ({ ...m, text: m.text ? m.text + " " + event.text : event.text }));
        }
      },
    );
    if (end.end === "done") patch((m) => ({ ...m, state: "done", listings: end.listings, web: end.web }));
    else if (end.end === "discarded") patch((m) => ({ ...m, state: "removed", text: REMOVED[end.reason] ?? REMOVED.model_unavailable, listings: [] }));
    else {
      // Nothing was answered: drop the empty answer bubble and say chat is unavailable.
      setMessages((old) => old.filter((m) => m.id !== answerId));
      setUnavailable(UNAVAILABLE[end.reason] ?? "Chat isn't available right now. You can still read the written answers below.");
    }
    setStatus("");
    setBusy(false);
  }
  /**
   * @summary Puts a box's full answer into this conversation, then sends a typed question (brief 13).
   * Syntax: async; the answer bubble appears at once with the box's text, and is replaced by
   *   the server's copy when it arrives (the same text unless the box changed meanwhile).
   * Logic: the server stores the exchange first (postDig), so the question sent next is
   *   answered with that review in its history. Ignored while an answer is being written.
   * Connection: AiHelper calls it when src/data/assistant.ts receives a new seed.
   */
  async function dig(seed: DigSeed) {
    if (busy) return;
    const answerId = nextId.current++;
    setUnavailable("");
    setMessages((old) => [...old, { id: answerId, role: "assistant", text: seed.text, state: "done", listings: [] }]);
    const persona = getPersona();
    const stored = await postDig({ conversationId: conversation.current, kind: seed.kind, listingId: seed.listingId, listingIds: seed.listingIds, area: seed.area, persona, guesses: personaFacts(persona, new Date().toISOString()).guesses });
    if (stored) setMessages((old) => old.map((m) => (m.id === answerId ? { ...m, text: stored.text } : m)));
    if (seed.question) await ask(seed.question);
  }
  function reset() {
    if (busy) return;
    conversation.current = crypto.randomUUID();
    setMessages([]);
    setUnavailable("");
  }
  return { messages, busy, status, unavailable, ask, dig, reset };
}
