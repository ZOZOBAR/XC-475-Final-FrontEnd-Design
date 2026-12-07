import { execFileSync } from "node:child_process";
import {
  cpSync,
  readFileSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import brand from "../src/data/brand.json" with { type: "json" };

// Syntax: execFileSync passes arguments without shell interpolation.
// Logic: build only the static frontend; keep the source repo private.
// Connection: a separate public repository hosts the compiled demo.
const source = process.cwd();
const repository = "https://github.com/VedantKejariwal/xc475-mvp1-demo.git";
/* Syntax: a constant; an empty string turns the custom domain off.
   Logic (2026-12-07): the site is served from its own domain. GitHub Pages reads the domain from
   a file named CNAME at the top of the published branch, and this script replaces every file on
   each publish, so the file is written here every time. On its own domain the site sits at the
   root, so the build uses base "/" instead of the repository path.
   Connection: DNS for the domain points at GitHub Pages (four A records and a www CNAME, set in
   Cloudflare by Dhruv); the API allows this origin (backend/cf-handler.mjs SITE_ORIGINS,
   backend/worker.mjs). */
const siteDomain = "nestq.org";
const siteBase = siteDomain ? "/" : "/xc475-mvp1-demo/";
const siteUrl = siteDomain ? "https://" + siteDomain + "/" : "https://vedantkejariwal.github.io/xc475-mvp1-demo/";
const branch = "gh-pages";
const run = (command, args, cwd = source) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: "pipe" });
const sourceBranch = run("git", ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
if (!["astra", "mvp2", "demo-day", "MVP1-Final"].includes(sourceBranch))
  throw new Error("Publish only an authorized app branch.");
/**
 * Syntax: `apiBranch` is true for the branches that ship the API-backed app.
 * Logic: Ved named `mvp2` the release branch on 2026-11-09 (it is astra plus the brief 04 map
 *   work), so it is authorized here and gets the same checks and manifest fields as astra: an
 *   HTTPS API origin is required and build-info.json records the listing and data snapshots.
 *   `demo-day` (cut from mvp2 on 2026-12-06, Ved's working branch for Demo Day) is authorized the
 *   same way and gets the same checks.
 * Connection: every `apiBranch` use below was `sourceBranch === "astra"` before.
 */
const apiBranch = ["astra", "mvp2", "demo-day"].includes(sourceBranch);
if (
  apiBranch &&
  !process.env.VITE_API_BASE_URL?.startsWith("https://")
)
  throw new Error("A verified HTTPS API origin is required.");
run("npm", ["run", "build", "--", "--base=" + siteBase]);

// Syntax: mkdtemp creates an isolated clone; cp copies only dist files.
// Logic: remove old generated assets from this disposable hosting clone.
// Connection: no source history, private emails or dependencies are published.
const exists = run("git", ["ls-remote", "--heads", repository, branch]).trim();
const target = mkdtempSync(resolve(source, ".pages-publish-"));
run("git", [
  "clone",
  ...(exists ? ["--branch", branch] : []),
  repository,
  target,
]);
if (!exists) run("git", ["checkout", "--orphan", branch], target);
run("git", ["config", "user.name", "VedantKejariwal"], target);
run(
  "git",
  ["config", "user.email", "88481934+VedantKejariwal@users.noreply.github.com"],
  target,
);
for (const name of readdirSync(target))
  if (name !== ".git")
    rmSync(resolve(target, name), { recursive: true, force: true });
cpSync(resolve(source, "dist"), target, { recursive: true });
writeFileSync(resolve(target, ".nojekyll"), "");
if (siteDomain) writeFileSync(resolve(target, "CNAME"), siteDomain + "\n");
// Syntax: a small JSON manifest records this exact source revision.
// Logic: verify a published release even when a browser has old assets cached.
// Connection: contains no credentials, source code or private records.
writeFileSync(
  resolve(target, "build-info.json"),
  JSON.stringify(
    {
      app: brand.name,
      tagline: brand.tagline,
      sourceBranch,
      apiBaseUrl: process.env.VITE_API_BASE_URL || null,
      listingSnapshot:
        apiBranch
          ? (() => {
              const d = JSON.parse(
                readFileSync(
                  resolve(source, "src/data/listings-snapshot.json"),
                  "utf8",
                ),
              );
              return {
                period: d.period,
                retrievedAt: d.retrievedAt,
                examples: d.homes.length,
                sha256: d.sha256,
              };
            })()
          : null,
      sourceCommit: run("git", ["rev-parse", "HEAD"]).trim(),
      dataSnapshot:
        apiBranch
          ? JSON.parse(
              readFileSync(
                resolve(source, "backend/data/neighborhoods.json"),
                "utf8",
              ),
            ).capturedAt
          : "2026-10-14",
    },
    null,
    2,
  ),
);

writeFileSync(
  resolve(target, "README.md"),
  `# ${brand.name} — ${brand.tagline}\n\nBuilt frontend only. Mock homes and profiles; dated public evidence is separate. No live AI, login, payments or official landlord blacklist.\n`,
);

// Syntax: git commits the prepared files, then pushes this hosting branch.
// Logic: one reproducible refresh; unchanged builds need no duplicate commit.
// Connection: GitHub Pages builds after the push; verify its public URL next.
run("git", ["add", "."], target);
if (run("git", ["diff", "--cached", "--name-only"], target).trim()) {
  const sha = run("git", ["rev-parse", "--short", "HEAD"]).trim();
  run(
    "git",
    ["commit", "-m", "Publish " + brand.name + " from " + sha],
    target,
  );
  // Syntax: -c applies only to this command, not the user's Git configuration.
  // Logic: buffer this small photo build to avoid rejected chunked HTTP uploads.
  // Connection: the verified asset publisher works with the new local images.
  run(
    "git",
    ["-c", "http.postBuffer=524288000", "push", "origin", branch],
    target,
  );
}
console.log(
  "Built files pushed. Verify the site at " + siteUrl,
);
