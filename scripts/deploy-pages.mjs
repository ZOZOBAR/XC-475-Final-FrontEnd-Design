import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

// Syntax: execFileSync passes arguments without shell interpolation.
// Logic: build only the static frontend; keep the source repo private.
// Connection: a separate public repository hosts the compiled demo.
const source = process.cwd();
const repository = "https://github.com/VedantKejariwal/xc475-mvp1-demo.git";
const branch = "gh-pages";
const run = (command, args, cwd = source) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: "pipe" });
if (run("git", ["rev-parse", "--abbrev-ref", "HEAD"]).trim() !== "mvp1Demo")
  throw new Error("Publish from mvp1Demo, not main.");
run("npm", ["run", "build", "--", "--base=/xc475-mvp1-demo/"]);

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
writeFileSync(
  resolve(target, "README.md"),
  "# MVP1 housing demo\n\nBuilt frontend only. Mock homes and profiles; dated public evidence is separate. No live AI, login, payments or official landlord blacklist.\n",
);

// Syntax: git commits the prepared files, then pushes this hosting branch.
// Logic: one reproducible refresh; unchanged builds need no duplicate commit.
// Connection: GitHub Pages builds after the push; verify its public URL next.
run("git", ["add", "."], target);
if (run("git", ["diff", "--cached", "--name-only"], target).trim()) {
  const sha = run("git", ["rev-parse", "--short", "HEAD"]).trim();
  run("git", ["commit", "-m", "Publish demo from " + sha], target);
  run("git", ["push", "origin", branch], target);
}
console.log(
  "Built files pushed. Verify GitHub Pages at https://vedantkejariwal.github.io/xc475-mvp1-demo/",
);
