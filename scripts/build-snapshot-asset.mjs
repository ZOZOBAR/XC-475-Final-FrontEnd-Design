import { mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { compactSnapshot } from "./lib/snapshot.mjs";

// Syntax: top-level await runs the async builder; gzipSync returns a Buffer written as-is.
// Logic: write the same compact snapshot the Worker embeds as one static gzip file under
//   public/, so Vite copies it next to the built site. It is generated on every build and is
//   not committed (see .gitignore); the browser fetches it only when the hosted API fails.
// Connection: `npm run build` runs this first; src/data/localApi.ts loads
//   `${BASE_URL}data/snapshot.json.gz` and hands it to backend/api.mjs route().
const data = await compactSnapshot();
const gz = gzipSync(JSON.stringify(data));
await mkdir("public/data", { recursive: true });
await writeFile("public/data/snapshot.json.gz", gz);
console.log(
  JSON.stringify({ file: "public/data/snapshot.json.gz", bytes: gz.length, capturedAt: data.capturedAt }),
);
