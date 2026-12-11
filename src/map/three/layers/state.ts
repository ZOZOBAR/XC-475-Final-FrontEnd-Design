/**
 * @summary One small fact two layers share: are the buildings being drawn by three.js?
 * Syntax: a plain mutable object; layers are plain modules, so an import is the link.
 * Logic: when the game look draws the buildings, the shadows layer must not also lay its
 *   shadow film over walls that are no longer where MapLibre's blocks were (the game look takes
 *   shadows itself). When the game look is switched off, the film comes back.
 * Connection: set by buildings.ts, read by shadows.ts every frame.
 */
export const sceneFlags = { buildings3d: false, buildingsPending: false };
