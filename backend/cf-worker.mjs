import snapshotGzip from "../public/data/snapshot.json.gz";
import { createHandler } from "./cf-handler.mjs";

/**
 * @summary Worker entry for Ved's Cloudflare account: the shared handler plus the bundled snapshot.
 * Syntax: wrangler's `Data` rule (wrangler.toml) turns the `.gz` import into an ArrayBuffer inside
 *   the bundle, so no base64 text is needed. `DecompressionStream("gzip")` inflates it as a stream
 *   and `new Response(stream).json()` parses the result. `export default` is the Worker module.
 * Logic: the snapshot is the same reviewed file the website ships (public/data/snapshot.json.gz,
 *   written by scripts/build-snapshot-asset.mjs, which wrangler runs before every dev or deploy).
 *   It is inflated at most once per Worker instance, and only when a non-AI route needs it.
 * Connection: wrangler.toml `main`. All behaviour is in backend/cf-handler.mjs, which the tests
 *   import directly because Node cannot import a .gz file. The first host still uses
 *   backend/worker.mjs through scripts/build-api-worker.mjs.
 */
export default createHandler({
  loadSnapshot: () => new Response(new Blob([snapshotGzip]).stream().pipeThrough(new DecompressionStream("gzip"))).json(),
});
