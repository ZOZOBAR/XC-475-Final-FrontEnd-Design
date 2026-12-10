/**
 * @summary The game-map look's decisions that do not need three.js: which stylised kind a
 *   building is drawn as, and its wall colour (brief 17 B).
 * Syntax: pure functions over a footprint (GeoJSON, with `id` and `height` in its properties).
 *   `hashOf` turns a footprint id into a fixed number between 0 and 1, so a building keeps its
 *   colour between visits. The shoelace sum gives a ring's area in square metres.
 * Logic: DECORATION, not data. Height and outline are real; the kind and the wall colour are a
 *   drawing choice from size, height and the City's building type:
 *     tower (45 m and up), shop (homes over shops), block (large or an apartment building),
 *     row (everything small), civic (no residential parcel joined: campus, shops, offices).
 *   Each kind has a small palette of brick, sand, cream, sage and slate that sits with the
 *   brand's green, brown and tan. With "Colour by" on, these colours are replaced by the data
 *   colour, so decoration can never be read as data.
 * Connection: three/layers/buildings.ts (the 3D picture) and MapNext.tsx (the same wall colours
 *   in the lite picture, through blockPaint's `skin` state) both call lookOf().
 */
export type LookKind = "tower" | "shop" | "block" | "row" | "civic";
export type BuildingLook = { kind: LookKind; colour: string; seed: number; areaM2: number };

const PALETTES: Record<LookKind, string[]> = {
  row: ["#D9654A", "#C9553D", "#E08A5E", "#E7A777", "#B85A45", "#EBC49A", "#D79A78", "#E3C6A8"],
  block: ["#F0D9B5", "#E6C199", "#D99C7A", "#F3E6CC", "#D8B994", "#E2AE8A", "#DCCFB6", "#C5D2B8"],
  shop: ["#F3E6CC", "#E6C199", "#E08A5E", "#F0D9B5", "#D99C7A", "#E3C6A8"],
  tower: ["#C6D6DF", "#B5C9D6", "#D6E0E3", "#B7C7CE", "#E1E6E2", "#CBD6D0"],
  civic: ["#E4D9CA", "#D9CBBA", "#CFD8D0", "#EDE2D0", "#DDCEBB", "#CAD3DA"],
};
/** Door and awning colours: the brand's green and brown, a brick, a navy and a mustard. */
export const ACCENTS = ["#1F6B45", "#9C3F2C", "#2F5D7C", "#D9A441", "#6E5546", "#3F8A5E"];

export function hashOf(text: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
/** Area of a [lng, lat] ring in square metres, good to a few percent at Boston's latitude. */
export function ringAreaM2(ring: ArrayLike<ArrayLike<number>>): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] * 82_300) * (ring[i][1] * 111_200) - (ring[i][0] * 82_300) * (ring[j][1] * 111_200);
  return Math.abs(sum) / 2;
}
export function lookOf(feature: GeoJSON.Feature, type: string | null | undefined): BuildingLook {
  const id = String(feature.properties?.id ?? "");
  const height = Number(feature.properties?.height) || 10;
  const g = feature.geometry;
  const outer = g.type === "Polygon" ? g.coordinates[0] : g.type === "MultiPolygon" ? g.coordinates[0]?.[0] : undefined;
  const areaM2 = outer ? ringAreaM2(outer) : 0;
  const kind: LookKind =
    height >= 45 ? "tower"
    : type === "Residential + commercial" ? "shop"
    : type === "Apartment building, 7+ units" || type === "Condominium building" || (type && areaM2 >= 420) ? "block"
    : type ? "row"
    : areaM2 >= 1500 || height >= 24 ? "civic"
    : "row";
  const seed = hashOf(id);
  const palette = PALETTES[kind];
  return { kind, colour: palette[Math.floor(hashOf(id, 7) * palette.length) % palette.length], seed, areaM2 };
}
