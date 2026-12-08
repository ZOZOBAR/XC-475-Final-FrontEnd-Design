/**
 * @summary Draws the Home page banner (public/brand/nestq-banner.svg): Boston row houses at dusk
 *   with the NestQ bird on a roof.
 * Syntax: plain Node, no packages. `rand()` is a small seeded generator, so the same file comes
 *   out on every run. Template strings build SVG shapes; the bird's paths are copied out of
 *   public/brand/nestq-mark.svg with a regular expression, so it is the same bird as the logo.
 * Logic: three layers of buildings (far skyline, row houses with lit windows, dark front roofs)
 *   on a deep brand-brown sky. The left side is kept low and quiet because the headline sits
 *   there. A small <style> inside the SVG makes the bird hop and a few windows fade, and turns
 *   both off for people who ask for reduced motion. It is an original drawing: no photo and no
 *   real building, so it needs no photo credit.
 * Connection: run with `npm run build:banner`; the banner is shown by the hero in
 *   src/HomeStory.tsx (.hero-banner in src/styles/redesign.css) and replaces the four area
 *   photos. The same run writes public/brand/nestq-bird.svg (the bird alone) for the save flight.
 */
import { readFileSync, writeFileSync } from "node:fs";

const W = 1600;
const H = 800;
const GROUND = 800;

/* Syntax: a linear congruential generator; returns 0..1. Logic: fixed seed = repeatable drawing. */
let seed = 20261207;
const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (a, b) => a + rand() * (b - a);
const r1 = (n) => Math.round(n * 10) / 10;

/* Brand colours (src/styles/redesign.css tokens and the nest twigs in the logo). */
const C = {
  skyTop: "#382b25",
  skyLow: "#6f5849",
  far: "#4f3f35",
  walls: ["#7c6252", "#866b59", "#6e5546", "#8c6e5a", "#755b4b"],
  roof: "#4a3a30",
  trim: "#a88a72",
  lit: "#f2c078",
  litSoft: "#daa275",
  dark: "#57453a",
  front: "#2c221c",
  tree: "#24503a",
  treeDeep: "#1b3f2d",
  moon: "#f4e9dc",
};

const parts = [];
const add = (s) => parts.push(s);

/* ---- Sky, moon, a few stars -------------------------------------------------------------- */
add(`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.skyTop}"/><stop offset="1" stop-color="${C.skyLow}"/></linearGradient></defs>`);
add(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
/* Dec 7 evening (Siyu, Figma D): a crescent with a soft glow that breathes slowly, so the moon
   belongs with the window lights. A mask cuts the crescent (works over the gradient sky); the three
   glow rings share one class. No rand() here, so the seeded houses and windows stay the same. */
add(`<defs><mask id="moon-cut"><rect x="1240" y="60" width="180" height="180" fill="#fff"/><circle cx="1352" cy="136" r="38" fill="#000"/></mask><filter id="moon-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs>`);
add(`<g class="moon-glow" filter="url(#moon-soft)"><circle cx="1330" cy="150" r="120" fill="${C.moon}" opacity="0.06"/><circle cx="1330" cy="150" r="86" fill="${C.moon}" opacity="0.1"/><circle cx="1330" cy="150" r="62" fill="${C.moon}" opacity="0.16"/></g>`);
add(`<circle cx="1330" cy="150" r="44" fill="${C.moon}" opacity="0.95" mask="url(#moon-cut)"/>`);
for (let i = 0; i < 26; i++) {
  const x = between(520, W - 20), y = between(30, 330);
  add(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(between(0.9, 1.9))}" fill="${C.moon}" opacity="${r1(between(0.25, 0.6))}"/>`);
}

/* ---- Far skyline: plain blocks, taller towards the right ---------------------------------- */
let x = 820;
while (x < W) {
  const w = between(46, 96);
  const lift = (x - 820) / (W - 820); // 0 at the left edge of the skyline, 1 at the right
  const h = between(210, 300) + lift * between(60, 200);
  add(`<rect x="${r1(x)}" y="${r1(GROUND - h)}" width="${r1(w)}" height="${r1(h)}" fill="${C.far}"/>`);
  if (rand() > 0.6) add(`<rect x="${r1(x + w * 0.3)}" y="${r1(GROUND - h - 22)}" width="${r1(w * 0.4)}" height="22" fill="${C.far}"/>`);
  x += w + between(-6, 14);
}

/* ---- Row houses: wall, cornice or roof, windows, door ------------------------------------- */
const twinkle = []; // window ids that fade in and out
const litIds = [], darkIds = []; // Dec 7 night: every lit / dark right-side window, picked without rand() so the drawing stays the same
let roofForBird = null;
x = -20;
let n = 0;
while (x < W + 20) {
  // Under the headline (left) the houses stay low and dim; they rise between x 760 and 1000.
  const leftSide = x < 760;
  const rise = Math.min(1, Math.max(0, (x - 760) / 240));
  // One taller flat-roofed apartment block near x 1100 is the bird's perch: high enough to sit
  // above the headline on phones, where the picture is cropped to a narrow slice.
  const perch = !roofForBird && x > 1070;
  const w = perch ? 118 : between(78, 112);
  const h = perch ? 452 : leftSide ? between(72, 112) : between(120, 190) + rise * between(70, 170);
  const top = GROUND - h;
  const wall = pick(C.walls);
  const kind = perch ? "flat" : pick(["flat", "flat", "gable", "mansard"]);
  if (perch) roofForBird = { x: x + w * 0.42, y: top - 7 };
  add(`<rect x="${r1(x)}" y="${r1(top)}" width="${r1(w)}" height="${r1(h)}" fill="${wall}"/>`);
  if (kind === "flat") {
    add(`<rect x="${r1(x - 3)}" y="${r1(top - 7)}" width="${r1(w + 6)}" height="9" rx="2" fill="${C.trim}"/>`);
  } else if (kind === "gable") {
    add(`<path d="M${r1(x - 5)} ${r1(top + 1)} L${r1(x + w / 2)} ${r1(top - 44)} L${r1(x + w + 5)} ${r1(top + 1)} Z" fill="${C.roof}"/>`);
  } else {
    add(`<path d="M${r1(x - 3)} ${r1(top + 1)} L${r1(x + 9)} ${r1(top - 36)} L${r1(x + w - 9)} ${r1(top - 36)} L${r1(x + w + 3)} ${r1(top + 1)} Z" fill="${C.roof}"/>`);
    add(`<rect x="${r1(x + w / 2 - 9)}" y="${r1(top - 28)}" width="18" height="20" rx="2" fill="${C.lit}" opacity="0.85"/>`);
  }
  // Chimney on some roofs.
  if (!perch && rand() > 0.45) {
    const cx = x + between(10, w - 26);
    const cTop = kind === "flat" ? top - 34 : top - 58;
    add(`<rect x="${r1(cx)}" y="${r1(cTop)}" width="14" height="${r1(top - cTop)}" fill="${C.roof}"/>`);
  }
  // Windows: a grid, most of them dark, some lit.
  const cols = w > 96 ? 3 : 2;
  const rows = Math.max(1, Math.floor((h - 62) / 46));
  const gap = (w - cols * 18) / (cols + 1);
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const wx = x + gap + col * (18 + gap), wy = top + 20 + row * 46;
      const lit = rand() < (leftSide ? 0.22 : 0.48);
      const id = "w" + n++;
      if (lit && !leftSide && twinkle.length < 9 && rand() > 0.72) twinkle.push(id);
      if (!leftSide) (lit ? litIds : darkIds).push(id);
      add(`<rect id="${id}" x="${r1(wx)}" y="${r1(wy)}" width="18" height="26" rx="2" fill="${lit ? (rand() > 0.3 ? C.lit : C.litSoft) : C.dark}"${lit ? "" : ' opacity="0.9"'}/>`);
    }
  add(`<rect x="${r1(x + w / 2 - 10)}" y="${GROUND - 34}" width="20" height="34" rx="2" fill="${C.roof}"/>`);
  x += w + 3;
}

/* ---- Front: trees and a dark strip of nearer roofs ---------------------------------------- */
for (let t = 0; t < 15; t++) {
  const tx = between(0, W), s = tx < 760 ? between(18, 28) : between(26, 44);
  add(`<rect x="${r1(tx - 3)}" y="${GROUND - 52}" width="6" height="52" fill="${C.front}"/>`);
  add(`<circle cx="${r1(tx)}" cy="${r1(GROUND - 50 - s * 0.5)}" r="${r1(s)}" fill="${t % 2 ? C.tree : C.treeDeep}"/>`);
  add(`<circle cx="${r1(tx + s * 0.7)}" cy="${r1(GROUND - 44 - s * 0.2)}" r="${r1(s * 0.68)}" fill="${t % 2 ? C.treeDeep : C.tree}"/>`);
}
x = -10;
while (x < W) {
  const w = between(110, 190), h = between(26, 58);
  add(`<rect x="${r1(x)}" y="${r1(GROUND - h)}" width="${r1(w)}" height="${r1(h)}" fill="${C.front}"/>`);
  x += w - 2;
}

/* ---- The NestQ bird, copied from the logo file -------------------------------------------- */
const mark = readFileSync(new URL("../public/brand/nestq-mark.svg", import.meta.url), "utf8");
const bird = mark.match(/<g clip-path="url\(#nq-bird-clip\)">([\s\S]*?)<\/g>/)?.[1];
if (!bird) throw new Error("Bird group not found in public/brand/nestq-mark.svg");
if (!roofForBird) throw new Error("No roof picked for the bird; change the seed or the range");
// The bird's own box is about x 134..202, y 12..58 with its feet at y≈57; scale 2 and stand it on the roof.
const S = 2;
/* Dec 7 evening (Siyu: "the bird looks out of place"). Syntax: the logo's paths are split by kind:
   the two stroked paths are legs and feet, the dark and white eye paths blink, the rest is the body.
   Logic: before, the whole bird (feet too) jumped twice and tilted 4°, so the feet slid on the roof.
   Now: the body breathes, squashes before a hop and on landing, and turns a little now and then,
   all around the feet; only the hop itself lifts the whole bird, straight up, once every 9 s.
   Connection: <style> below; same paths as public/brand/nestq-mark.svg. */
const paths = bird.match(/<path[^>]*\/>/g) ?? [];
const feet = paths.filter((p) => p.includes("stroke="));
const eyes = paths.filter((p) => /fill="(#1E1E1E|white)"/.test(p));
const body = paths.filter((p) => !feet.includes(p) && !eyes.includes(p));
if (feet.length !== 2 || eyes.length !== 2) throw new Error("Bird paths changed in nestq-mark.svg; update the split");
// Dec 7 night (Siyu: tap the bird to make it hop). Two empty targets before the bird: Home swaps the
// image URL between #hop-a and #hop-b on a tap, :target picks one, and each has its own keyframes
// so a second tap restarts the jump. Connection: HomeStory.tsx BirdTap.
add(`<g id="hop-a"/><g id="hop-b"/>`);
add(`<g id="bird" transform="translate(${r1(roofForBird.x - 168 * S)} ${r1(roofForBird.y - 57 * S)}) scale(${S})"><g class="jump"><g class="hop"><g class="feet">${feet.join("")}</g><g class="squash"><g class="breathe"><g class="look">${body.join("")}<g class="blink">${eyes.join("")}</g></g></g></g></g></g></g>`);

/* Dec 7 night (Siyu: "do the windows still flicker?"): yes, but 9 slow ones were hard to see.
   Ten more lit windows dim and come back on a shorter cycle, and six dark ones switch on now and then.
   Chosen by position in the lists (no rand()), so the houses and windows are drawn exactly as before. */
const extraLamps = litIds.filter((id, i) => i % 5 === 2 && !twinkle.includes(id)).slice(0, 10);
const switchOn = darkIds.filter((_, i) => i % 9 === 4).slice(0, 6);
/* ---- Motion inside the SVG (works when the file is used as an <img>) ---------------------- */
const style = `<style>
.hop,.squash,.breathe,.look{transform-box:fill-box;transform-origin:50% 100%}
.blink{transform-box:fill-box;transform-origin:50% 50%}
.hop{animation:hop 9s infinite}
@keyframes hop{0%,89.3%,92.6%,100%{transform:translateY(0);animation-timing-function:cubic-bezier(.2,0,0,1)}91.3%{transform:translateY(-5px);animation-timing-function:ease-in}}
.squash{animation:squash 9s infinite}
@keyframes squash{0%,88%,94%,100%{transform:none}89.3%{transform:scale(1.05,.9)}91.3%{transform:scale(.97,1.06)}92.6%{transform:scale(1.04,.94)}}
.breathe{animation:breathe 3s ease-in-out infinite}
@keyframes breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.01,1.02)}}
.look{animation:look 5.3s ease-in-out infinite}
@keyframes look{0%,62%,100%{transform:rotate(0)}68%,84%{transform:rotate(-6deg)}}
.blink{animation:blink 4.1s infinite}
@keyframes blink{0%,95%,100%{transform:scaleY(1)}97.5%{transform:scaleY(.1)}}
.jump{transform-box:fill-box;transform-origin:50% 100%}
#hop-a:target~#bird .jump{animation:jump-a .7s cubic-bezier(.2,0,0,1) 1}
#hop-b:target~#bird .jump{animation:jump-b .7s cubic-bezier(.2,0,0,1) 1}
@keyframes jump-a{0%,100%{transform:none}15%{transform:scale(1.06,.88)}40%{transform:translateY(-14px) scale(.96,1.07)}62%{transform:translateY(0) scale(1.05,.92)}78%{transform:translateY(-4px)}}
@keyframes jump-b{0%,100%{transform:none}15%{transform:scale(1.06,.88)}40%{transform:translateY(-14px) scale(.96,1.07)}62%{transform:translateY(0) scale(1.05,.92)}78%{transform:translateY(-4px)}}
.moon-glow{animation:glow 6s ease-in-out infinite}
@keyframes glow{0%,100%{opacity:.7}50%{opacity:1}}
${twinkle.map((id, i) => `#${id}{animation:lamp ${9 + (i % 4) * 3}s ease-in-out ${i * 1.3}s infinite}`).join("\n")}
${extraLamps.map((id, i) => `#${id}{animation:lamp ${6 + (i % 3) * 2}s ease-in-out ${0.7 + i * 0.9}s infinite}`).join("\n")}
${switchOn.map((id, i) => `#${id}{animation:switchon ${11 + (i % 3) * 4}s ease-in-out ${1.5 + i * 2.1}s infinite}`).join("\n")}
@keyframes switchon{0%,55%,100%{fill:${C.dark}}60%,90%{fill:${C.lit}}}
@keyframes lamp{0%,40%,100%{opacity:1}50%,80%{opacity:.15}}
@media (prefers-reduced-motion:reduce){.jump,.hop,.squash,.look,.blink,.moon-glow,${[...twinkle, ...extraLamps, ...switchOn].map((id) => "#" + id).join(",")}{animation:none}}
</style>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMaxYMax slice" role="img" aria-label="Drawing of Boston row houses at dusk with the NestQ bird on a roof">
${style}
${parts.join("\n")}
</svg>
`;
writeFileSync(new URL("../public/brand/nestq-banner.svg", import.meta.url), svg);

/* ---- The bird by itself, for the "saved" flight (src/motion/BirdFlight.ts) ----------------
   Syntax: the same copied paths in a tight viewBox. Logic: one source for the bird (the logo
   file), so the flying bird can never drift from the brand's bird. */
writeFileSync(
  new URL("../public/brand/nestq-bird.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="136 13 64 46" width="64" height="46" fill="none" role="img" aria-label="NestQ bird">\n${bird.trim()}\n</svg>\n`,
);
console.log("bird box (svg units):", JSON.stringify({ x: r1(roofForBird.x - 168 * S + 136 * S), y: r1(roofForBird.y - 57 * S + 13 * S), w: 64 * S, h: 46 * S }));
console.log("Wrote public/brand/nestq-banner.svg", (svg.length / 1024).toFixed(1) + " kB; bird at", roofForBird, "; fading windows:", twinkle.length);
