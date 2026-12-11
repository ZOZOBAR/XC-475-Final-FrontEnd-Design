/**
 * @summary The owner's off switch for the map upgrade that needs no rebuild (RUN-overnight
 *   safety net 2): one small JSON file on the site, read by every page load.
 * Syntax: `public/site-flags.json` is copied to the site's root by the build; `fetch(..., {
 *   cache: "no-store" })` plus a `?t=` that changes every 30 seconds asks for a fresh copy.
 *   `remoteState()` / `subscribeRemote()` are the two halves React's `useSyncExternalStore`
 *   needs. `localStorage["nestq-map-remote"]` remembers the last answer.
 * Logic: the file says `{ "mapNext": "on" }` or `{ "mapNext": "off" }`. Ved changes one word in
 *   the published file (GitHub's web editor, on the publishing repository's gh-pages branch) and
 *   within about a minute every new page load gets the old map:
 *   - the page starts "pending" and CityMap mounts the upgrade only once the answer is in (the
 *     fetch is tiny and finishes long before the map has loaded its tiles);
 *   - "off" unmounts the upgrade at once and is remembered, so the next load of that browser
 *     does not even start it (nextFlags.ts reads `lastRemote()`);
 *   - no answer within 2 seconds, a missing file or a broken file means "on": a failed check
 *     must never take the map away;
 *   - a visit with ?map=next ignores the switch (Ved can still show the new map), and
 *     ?map=classic never loads it.
 * Connection: started by CityMap.tsx when the upgrade is on; read by nextFlags.ts. Nothing is
 *   sent anywhere: this is a GET of a static file on the site's own origin.
 */
type Remote = "pending" | "on" | "off";
const KEY = "nestq-map-remote";
let state: Remote = "pending";
let started = false;
const listeners = new Set<() => void>();

/** Syntax: storage may be blocked, hence try/catch. Logic: the answer the last page load got, or null. */
export function lastRemote(): "on" | "off" | null {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === "off" || stored === "on" ? stored : null;
  } catch {
    return null;
  }
}

function settle(next: "on" | "off") {
  state = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* Optional storage: the answer still applies to this page view. */
  }
  for (const listener of listeners) listener();
}

/** Syntax: idempotent. Logic: ask once per page load; anything but a clear "off" is "on". */
export function startRemoteSwitch() {
  if (started || typeof window === "undefined") return;
  started = true;
  fetch(import.meta.env.BASE_URL + "site-flags.json?t=" + Math.floor(Date.now() / 30000), { cache: "no-store", signal: AbortSignal.timeout(2000) })
    .then((response) => (response.ok ? response.json() : null))
    .then((flags: { mapNext?: unknown } | null) => settle(flags?.mapNext === "off" ? "off" : "on"))
    .catch(() => settle("on"));
}
export const remoteState = (): Remote => state;
export function subscribeRemote(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
