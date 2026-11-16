/**
 * @summary Answers /api routes inside the browser from the bundled reviewed snapshot.
 * Syntax: `import()` loads backend/api.mjs lazily, so the ~60 kB of API code and the snapshot
 *   are fetched only when needed; `??=` caches the one in-flight promise; `DecompressionStream`
 *   is the browser's built-in gzip decoder (same call the Cloudflare Worker makes).
 * Logic: fetch `data/snapshot.json.gz` from the site's own base path, inflate it (or parse it
 *   directly if the host already decoded the gzip), then run the exact same `route()` the server
 *   and Worker run. The result is byte-for-byte what the hosted API would return for this
 *   snapshot: same dates, same statuses, nothing computed differently on the client.
 * Connection: src/data/api.ts apiGet() calls this when the hosted API is unreachable or does not
 *   serve a route yet; scripts/build-snapshot-asset.mjs writes the file on every `npm run build`.
 */
import { InputError, route } from "../../backend/api.mjs";
import { isRecord } from "./safe";

let snapshot: Promise<unknown> | null = null;
export const snapshotUrl = import.meta.env.BASE_URL + "data/snapshot.json.gz";

/**
 * @summary Downloads and inflates the bundled snapshot, then checks it is the snapshot.
 * Syntax: `AbortSignal.timeout(30000)` cancels a stalled download; the first two bytes
 *   0x1f 0x8b mark gzip; `body.json()` rejects when the bytes are not JSON.
 * Logic: fetch the file, inflate it unless the host already did, parse it, and require the
 *   four collections route() reads (neighborhood features, properties, reports, amenities). A
 *   truncated or replaced file is an error here rather than a crash inside route().
 * Connection: localRoute() below caches the promise; scripts/build-snapshot-asset.mjs writes
 *   the file. security review F9.
 */
async function loadSnapshot(): Promise<unknown> {
  const response = await fetch(snapshotUrl, { signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw new Error("Bundled snapshot missing");
  const bytes = new Uint8Array(await response.arrayBuffer());
  const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const body = gzipped
    ? new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")))
    : new Response(bytes);
  const data: unknown = await body.json();
  if (
    !isRecord(data) ||
    !isRecord(data.neighborhoods) ||
    !Array.isArray(data.neighborhoods.features) ||
    !Array.isArray(data.properties) ||
    !Array.isArray(data.reports) ||
    !Array.isArray(data.amenities)
  )
    throw new Error("Bundled snapshot is not valid");
  return data;
}

/**
 * @summary Runs one /api path against the bundled snapshot and returns route()'s answer.
 * Syntax: generic `<T>` lets apiGet's caller type the result; `??=` starts the snapshot load once
 *   and the `.catch` clears it so a failed load can be retried.
 * Logic: await the snapshot, call route() with a dummy origin; null means "not found". An
 *   InputError becomes the same "Check the selected filters." message the hosted API path uses.
 * Connection: dynamically imported and called by apiGet() in src/data/api.ts as the fallback.
 */
export async function localRoute<T>(path: string): Promise<T | null> {
  snapshot ??= loadSnapshot().catch((error) => {
    snapshot = null;
    throw error;
  });
  const data = await snapshot;
  try {
    return route(new URL(path, "https://nestq.local"), data) as T | null;
  } catch (error) {
    if (error instanceof InputError)
      throw new Error("Check the selected filters.", { cause: error });
    throw error;
  }
}
