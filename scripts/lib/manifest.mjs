import { readFile, writeFile, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
const manifestPath = "backend/data/manifest.json";
/**
 * @summary Records provenance for one dataset file in backend/data/manifest.json.
 * Syntax: `await readFile(...).catch(() => "{}")` returns an empty object when the manifest does
 *   not exist yet; `createHash("sha256").update(bytes).digest("hex")` hashes the written file.
 *   Write-then-rename makes the update atomic, like the other refresh scripts.
 * Logic: every import script calls this after writing its snapshot so one file lists, for each
 *   dataset: source URL, license text (verbatim or "not specified"), retrieval timestamp,
 *   observation period when the source states one, the file path and its sha256.
 * Connection: CLAUDE.md data rules require a manifest per dataset. docs/data-review.md points
 *   here; backend/api.mjs does not read it (provenance is also carried inside each file).
 */
export async function recordManifest(id, entry) {
  const manifest = JSON.parse(
    await readFile(manifestPath, "utf8").catch(() => "{}"),
  );
  const bytes = await readFile(entry.file);
  manifest[id] = {
    ...entry,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
  await writeFile(manifestPath + ".tmp", JSON.stringify(manifest, null, 2) + "\n");
  await rename(manifestPath + ".tmp", manifestPath);
  return manifest[id];
}
