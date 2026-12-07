import { useEffect, useRef, useState } from "react";
import { personaFacts } from "../../backend/persona.mjs";
import { askNestq, type ChatListing } from "./aiApi";
import { getPersona } from "./persona";

/**
 * @summary The Ask NestQ conversation: its messages and the one action that asks a question.
 * Syntax: a React hook (`useChat`) plus the types and the fixed sentences it shows. It lives
 *   in its own file because a component file may only export components (fast refresh).
 * Logic: see src/components/HelperChat.tsx, which draws what this holds.
 * Connection: called by src/AiHelper.tsx; talks to POST /api/ai/chat through askNestq().
 */
export const CHAT_MAX = 500;
export type ChatMessage = { id: number; role: "user" | "assistant"; text: string; state: "writing" | "done" | "removed"; listings: ChatListing[] };
export type ChatPage = { screen: string; listingId: string | null; shortlist: string[] };

const REMOVED: Record<string, string> = {
  check_failed: "I couldn't check that answer against NestQ's records, so I took it back. Try asking about one home or one area.",
  model_unavailable: "The answer didn't finish, so I took it back. Ask again in a moment.",
};
const UNAVAILABLE: Record<string, string> = {
  visitor_cap: "You've reached today's limit of 30 questions. Chat will be back tomorrow.",
  address_cap: "Chat has reached today's limit on this network. It will be back tomorrow.",
  bad_request: "That question couldn't be sent. Try a shorter one.",
};
const LOOKING: Record<string, string> = { search_listings: "Looking through the listings…", get_listing: "Reading that home's records…", get_area: "Reading the neighbourhood's records…" };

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
      { conversationId: conversation.current, message: question, persona, guesses: personaFacts(persona, new Date().toISOString()).guesses, screen: now.screen, listingId: now.listingId, shortlist: now.shortlist },
      (event) => {
        if (event.type === "tool") setStatus(LOOKING[event.name] ?? "Looking that up…");
        else {
          setStatus("Writing…");
          patch((m) => ({ ...m, text: m.text ? m.text + " " + event.text : event.text }));
        }
      },
    );
    if (end.end === "done") patch((m) => ({ ...m, state: "done", listings: end.listings }));
    else if (end.end === "discarded") patch((m) => ({ ...m, state: "removed", text: REMOVED[end.reason] ?? REMOVED.model_unavailable, listings: [] }));
    else {
      // Nothing was answered: drop the empty answer bubble and say chat is unavailable.
      setMessages((old) => old.filter((m) => m.id !== answerId));
      setUnavailable(UNAVAILABLE[end.reason] ?? "Chat isn't available right now. You can still read the written answers below.");
    }
    setStatus("");
    setBusy(false);
  }
  function reset() {
    if (busy) return;
    conversation.current = crypto.randomUUID();
    setMessages([]);
    setUnavailable("");
  }
  return { messages, busy, status, unavailable, ask, reset };
}
