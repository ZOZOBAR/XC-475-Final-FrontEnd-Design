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
/** Brief 18 item 3: for this many questions after a box put its answer into a conversation, another
 *  question from the same box is just asked (the server still has the answer in its last 6 exchanges). */
const SEED_KEEPS = 4;
/**
 * @summary Which boxes also store their full answer on the server when a question is typed from the points.
 * Syntax: a frozen lookup by box kind; true means "POST /api/ai/dig first", false means "just ask".
 * Logic (measured on the local Worker, Dec 10, 16 real answers about one home): with the full
 *   review stored in the history, the model opened 4 of 8 answers to a plain fact question by
 *   taking the review back ("I should correct my last reply ... please disregard those figures"),
 *   because it sees an earlier answer of its own with no tool result behind it. The visitor who
 *   asked from the points never saw that review, so the sentence makes no sense to them. Without
 *   the stored review: 0 of 8. A listing's boxes do not need it: the listing id travels with
 *   every question (the page, or `carried` below) and the server reads the same records. The
 *   Compare and Neighborhoods boxes keep it, because their subject (which homes, which area) is
 *   not in the page context. "Dig deeper" always stores it, as before. Turning `review` and
 *   `tour` back to true restores the old background; the real fix is on the server (see the
 *   brief 18 report: mark a stored box as checked context) and needs its own PR with evals.
 * Connection: dig() below; digRoute() and chatRoute() in backend/ai-chat.mjs.
 */
const POINTS_BACKGROUND: Readonly<Record<DigSeed["kind"], boolean>> = Object.freeze({ review: false, tour: false, compare: true, area: true });
export type ChatMessage = { id: number; role: "user" | "assistant"; text: string; state: "writing" | "done" | "removed"; listings: ChatListing[]; web?: WebSource[] | null; /** A short line above the message saying what it is about (a conversation carried over from the map's roof card). */ label?: string; /** Brief 18 item 3: the short points of an AI box, drawn as a list instead of `text`, when the visitor asked a question from the points. */ points?: string[] };
/** A conversation started somewhere else (the roof card's inline chat), handed to the sidebar. */
export type ChatHandoff = { conversationId: string; messages: ChatMessage[]; /** The home the conversation is about. */ listingId?: string };
/** Brief 20 (chat context). Syntax: `compared` is optional, so the roof card's own chat and older
 *  callers need no change. Logic: the ids of the homes laid side by side on the Compare page, in
 *  the order shown; without them the chat answered "which one?" about the shortlist. Connection:
 *  src/App.tsx fills it; ask() below sends it; `page.compared` in backend/ai-chat.mjs. */
export type ChatPage = { screen: string; listingId: string | null; shortlist: string[]; compared?: string[] };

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
  // Brief 20 (security). Syntax: one more reason code from the server. Logic: "wait" is the
  // short-burst limit (many questions from one network in the same minute); it clears within a
  // minute, so the words are the same as "busy". Connection: reserveCall() in backend/ai-review.mjs.
  wait: "NestQ is busy right now. Try again in a moment.",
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
  const conversation = useRef<string>(crypto.randomUUID());
  const nextId = useRef(1);
  // The home a carried-over conversation is about (brief 17 A4); null for an ordinary chat.
  const carried = useRef<string | null>(null);
  const pageRef = useRef(page);
  useEffect(() => {
    pageRef.current = page;
  });
  /* Brief 18 item 3. Syntax: two refs (values kept between renders without redrawing): how many
     questions this chat has sent, and which box last put its answer into this conversation.
     Logic: a second question typed in the same box must read as the next line of the same
     conversation, not start with the box's answer again. The server keeps the last
     CHAT.historyMessages (6) exchanges, so within SEED_KEEPS questions the box's full answer is
     still behind the model. Connection: dig() below; cleared by reset() and adopt(). */
  const asked = useRef(0);
  const seeded = useRef<{ key: string; asked: number } | null>(null);

  async function ask(question: string) {
    if (busy) return;
    asked.current++;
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
      { conversationId: conversation.current, message: question, persona, guesses: personaFacts(persona, new Date().toISOString()).guesses, // A conversation carried over from a roof card is still about that home, although the
      // page behind the sidebar (Neighborhoods) has no listing open: without this the model
      // answers "no listing is open on this page". A listing page the visitor opens later wins.
      screen: now.screen, listingId: now.listingId ?? carried.current, shortlist: now.shortlist, compared: now.compared, web: webSearchOn() },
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
   *   Brief 18 item 3 (Ved: "it must feel like a continuation"): what the visitor SEES as
   *   NestQ's first message is what they were looking at.
   *   1. A question typed from the short points (`seed.question` and `seed.points`): the first
   *      message is those points, as a list, then the question, then the answer. The full
   *      answer is not drawn. Whether it is also stored on the server as background for the
   *      model depends on the kind of box (POINTS_BACKGROUND above); the server's copy never
   *      replaces the points.
   *   2. "Dig deeper" (no question): the full answer is the message, as before.
   *   3. Another question from the same box soon after (see `seeded` above): only the question
   *      is sent; nothing is repeated and nothing is stored twice.
   * Connection: AiHelper calls it when src/data/assistant.ts receives a new seed;
   *   ListingReviewCard.tsx calls it for the roof card's inline chat; ChatMessages draws `points`.
   */
  async function dig(seed: DigSeed) {
    if (busy) return;
    const key = JSON.stringify([seed.kind, seed.listingId, seed.listingIds, seed.area]);
    if (seed.question && seeded.current?.key === key && asked.current - seeded.current.asked < SEED_KEEPS) return ask(seed.question);
    const fromPoints = !!seed.question && !!seed.points?.length;
    const answerId = nextId.current++;
    setUnavailable("");
    setMessages((old) => [...old, { id: answerId, role: "assistant", text: fromPoints ? seed.points!.join(". ") : seed.text, points: fromPoints ? seed.points : undefined, state: "done", listings: [] }]);
    const persona = getPersona();
    const stored = fromPoints && !POINTS_BACKGROUND[seed.kind] ? null : await postDig({ conversationId: conversation.current, kind: seed.kind, listingId: seed.listingId, listingIds: seed.listingIds, area: seed.area, persona, guesses: personaFacts(persona, new Date().toISOString()).guesses });
    if (stored || fromPoints) seeded.current = { key, asked: asked.current };
    if (stored && !fromPoints) setMessages((old) => old.map((m) => (m.id === answerId ? { ...m, text: stored.text } : m)));
    if (seed.question) await ask(seed.question);
  }
  /**
   * @summary Takes over a conversation that was started in a card (brief 17 A4).
   * Syntax: replaces this chat's conversation id and message list in one step.
   * Logic: the server keeps a conversation's history under its id, so using the card's id here
   *   means the next question is answered with everything said in the card behind it: it is
   *   the same conversation, not a copy. Whatever this chat showed before is replaced.
   * Connection: src/AiHelper.tsx calls it when assistant.ts receives a handoff; the card's side
   *   is ListingReviewCard.tsx (`chat="inline"`).
   */
  function adopt(handoff: ChatHandoff) {
    if (busy) return;
    conversation.current = handoff.conversationId;
    carried.current = handoff.listingId ?? null;
    seeded.current = null;
    nextId.current = handoff.messages.reduce((max, m) => Math.max(max, m.id), 0) + 1;
    setMessages(handoff.messages.filter((m) => m.state !== "writing"));
    setUnavailable("");
  }
  /** The id the server knows this conversation by (read when handing it to the sidebar). */
  const conversationId = () => conversation.current;
  function reset() {
    if (busy) return;
    conversation.current = crypto.randomUUID();
    carried.current = null;
    seeded.current = null;
    setMessages([]);
    setUnavailable("");
  }
  return { messages, busy, status, unavailable, ask, dig, reset, adopt, conversationId };
}
