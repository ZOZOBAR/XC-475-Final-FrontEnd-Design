/**
 * @summary The plain-words list of what NestQ's server saves about a visitor ("What NestQ saves").
 * Syntax: a frozen array of `{ table, title, text, columns }`. `columns` names every column of
 *   that D1 table; `text` is the sentence a visitor reads.
 * Logic: the notice must be true, so it is written next to the schema it describes and a test
 *   (the activity tables of migration 0005 are here too; the events they may hold are listed
 *   in backend/activity.mjs ACTIVITY_EVENTS, which the panel shows under "What you do")
 *   (backend/saved-data.test.mjs) reads the migration files and fails if a table or column is
 *   added, renamed or removed without this list being updated. Listing facts (migration 0001)
 *   are public records, not visitor data, so they are not here.
 * Connection: shown by src/components/DataNotice.tsx inside the persona panel; tables in
 *   backend/d1/migrations/0002 to 0004; mirrored in docs/backend.md.
 */
export const SAVED_SENTENCE = "NestQ saves your answers, what you do on the site, addresses you search and your chat messages to improve its recommendations, with no name or email attached.";
export const BROWSER_ONLY_SENTENCE = "Your answers and what you click are kept in this browser only.";

export const SAVED = Object.freeze([
  {
    table: "visitors",
    title: "A random id for this browser",
    text: "A random id made in your browser, and when it was first and last seen. It is not made from your name, email or device. There are no accounts yet, so the account field is empty.",
    columns: ["id", "account_id", "created_at", "last_seen_at"],
  },
  {
    table: "persona_snapshots",
    title: "Your answers",
    text: "What you told NestQ you want: budget, bedrooms, where you need to be, how you travel and your longest commute, areas, move-in date, what matters to you, guesses you removed, and the words you typed in “What you're looking for”. A copy is saved each time they change, with the time.",
    columns: ["id", "visitor_id", "account_id", "persona_hash", "persona_json", "created_at"],
  },
  {
    table: "events",
    title: "What you click",
    text: "Homes you open, save, remove or compare, how many seconds you stayed on a home, and areas you look at on the map. Each is saved with the home's id, area, bedrooms and rent, and the time.",
    columns: ["id", "visitor_id", "account_id", "type", "listing_id", "area", "beds", "rent", "seconds", "at", "received_at"],
  },
  {
    table: "sessions",
    title: "Each visit",
    text: "When a visit in one tab started, whether it was on a phone, tablet or computer, the screen and window size (rounded), the browser's name and main version, the site you came from (its name only, not the page) and the first page you opened.",
    columns: ["id", "visitor_id", "account_id", "started_at", "received_at", "device", "screen_w", "screen_h", "viewport_w", "viewport_h", "browser", "referrer_host", "landing_page"],
  },
  {
    table: "activity",
    title: "What you do on the site",
    text: "The pages you open, in order, and how long each was on screen; the named buttons, cards, tabs and links you click; filters you change; how far you scroll and which sections you open; a listing or map building your pointer rests on; how you move the map; how long each survey question takes; when a review or chat answer is shown; and links you follow to other sites. Each is saved with the time and, where it applies, the home and area.",
    columns: ["session_id", "seq", "visitor_id", "account_id", "event", "at", "received_at", "page", "page_seq", "listing_id", "area", "target", "value", "num", "extra", "search_text"],
  },
  {
    table: "activity_counts",
    title: "Daily activity counts",
    text: "How many of those actions were saved today for your id and for the whole site, to keep the service within its limits.",
    columns: ["day", "scope", "n"],
  },
  {
    table: "chat_messages",
    title: "Your chat messages",
    text: "Each question you send to Ask NestQ and each answer it showed you, in order, with the time, and whether the answer used a web search.",
    columns: ["id", "visitor_id", "account_id", "conversation_id", "role", "text", "created_at", "source"],
  },
  {
    table: "reviews",
    title: "Reviews written for you",
    text: "The text of each AI review, which home it is about, which AI model wrote it, a short fingerprint of your answers and of the home's records at the time, and the id that first asked for it.",
    columns: ["id", "listing_id", "persona_hash", "facts_hash", "model", "text", "visitor_id", "account_id", "created_at"],
  },
  {
    table: "ai_boxes",
    title: "AI boxes written for you",
    text: "The short points and the full answer of each AI box written from what you told NestQ, which home, homes or area it is about, which AI model wrote it, a short fingerprint of your answers and of the records at the time, and the id that first asked for it. General boxes, written for no one in particular, keep no id.",
    columns: ["id", "kind", "subject", "persona_hash", "facts_hash", "model", "points_json", "answer", "visitor_id", "account_id", "created_at"],
  },
  {
    table: "usage",
    title: "Daily counts",
    text: "How many AI requests your id made today, their size and cost, and the time of the last one, to keep the service within its limits. The same counts are kept for your network address, which is stored only as a scrambled code that changes every day.",
    columns: ["day", "scope", "kind", "calls", "input_tokens", "output_tokens", "cost_micro_usd", "last_at"],
  },
  {
    table: "ai_checks",
    title: "Site-wide totals",
    text: "How many AI answers were kept or thrown away each day, and why. These are totals for the whole site and are not linked to you.",
    columns: ["day", "kind", "outcome", "n"],
  },
]);

/* Plain statements shown under the list. Each is checked against the code in the test or by
   the route tests named beside it. */
export const SAVED_NOTES = Object.freeze([
  "Addresses you type into the address search are saved as you typed them (up to 120 characters), with whether a building matched.",
  "NestQ does not ask for or save your name, email or phone number. If you type one into the survey, the chat or the address search, it is saved as part of what you typed. Nothing you type anywhere else is saved.",
  "NestQ does not save your network address, your location, your keystrokes, a recording of your screen or a fingerprint of your device.",
  "To write a review or a chat answer, what you said you want and your question are sent to the AI model's provider (Anthropic). The words you type in “What you're looking for” are sent to it only to be read.",
  "When “Search the web” is on in Ask NestQ, Anthropic may turn your question into a web search, so search words based on it go to Anthropic's search provider. Turn the switch off to stop this; this browser remembers your choice.",
  "Your network address itself is not stored, and nothing you type is written to logs.",
  "Reset clears the copy in this browser. Removing what is already saved on NestQ's server is not available yet.",
]);
