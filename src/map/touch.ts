/**
 * @summary Says whether the visitor's main pointer is a finger.
 * Syntax: `window.matchMedia("(pointer: coarse)")` is the same test the stylesheets use in
 *   `@media (pointer: coarse)`; `.matches` is true on phones and tablets.
 * Logic: a touch screen has no click, no hover and no Esc key, so copy that names them says
 *   "Tap" and names the on-screen button instead. Read at render time: a device does not change
 *   its pointer mid-visit.
 * Connection: FirstHint.tsx (the first-visit hint) and the roof tag in RoofCard.tsx. Removing it
 *   only brings back the desktop wording on phones.
 */
export const touchScreen = (): boolean => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
