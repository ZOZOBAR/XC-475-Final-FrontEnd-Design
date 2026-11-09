import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { loadDatasets } from "../backend/datasets.mjs";
import { compactSnapshot } from "./lib/snapshot.mjs";
const target = process.argv[2];
if (!target)
  throw new Error("Usage: node scripts/build-api-worker.mjs OUTPUT_DIRECTORY");
// Same compact snapshot the website ships as public/data/snapshot.json.gz (scripts/lib/snapshot.mjs).
const data = await compactSnapshot();
const sources = await Promise.all(
  ["backend/geo.mjs", "backend/api.mjs", "backend/worker.mjs"].map((f) =>
    readFile(f, "utf8"),
  ),
);
const code = sources
  .map((s) =>
    s
      .replace(/^import .*?;\n/gm, "")
      .replace(/^export (?=(function|class|const) )/gm, ""),
  )
  .join("\n");
const bundle =
  "const SNAPSHOT_GZIP=" +
  JSON.stringify(gzipSync(JSON.stringify(data)).toString("base64")) +
  ";\n" +
  code;
await mkdir(target + "/server", { recursive: true });
await mkdir(target + "/.openai", { recursive: true });
await writeFile(target + "/server/index.js", bundle);
await copyFile("backend/hosting.json", target + "/.openai/hosting.json");
console.log(
  JSON.stringify({
    bytes: Buffer.byteLength(bundle),
    capturedAt: data.capturedAt,
    datasets: Object.keys(loadDatasets()),
  }),
);
