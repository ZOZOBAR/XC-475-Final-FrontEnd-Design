/**
 * @summary Types for the two exports the website imports from backend/api.mjs.
 * Syntax: a `.d.mts` file next to `api.mjs` is what TypeScript reads when a `.ts` file imports
 *   the JavaScript module; nothing else in the backend is typed here.
 * Logic: `route` takes a URL and the reviewed snapshot and returns the JSON body an API route
 *   would send, or null for an unknown path; `InputError` marks a bad filter (HTTP 400 on the
 *   server). Both are declared loosely (`unknown`) because the client already has its own
 *   response types in src/data/api.ts.
 * Connection: imported by src/data/localApi.ts for the in-browser fallback.
 */
export function route(url: URL, data: unknown): unknown;
export class InputError extends Error {}
