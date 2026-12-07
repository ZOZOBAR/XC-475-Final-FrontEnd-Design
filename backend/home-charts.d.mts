/**
 * @summary TypeScript types for backend/home-charts.mjs (the numbers behind the listing graphs).
 * Syntax: `export function` / `export const` declarations only; no code runs here.
 * Logic: the .mjs file is plain JavaScript so Node tests can import it directly; this file tells
 *   the React code what each function takes and returns.
 * Connection: imported through src/data/homeCharts.ts and src/components/HomeCharts.tsx.
 */
export type RentBin = { from: number; to: number; count: number; home: boolean; label: string };
export type RentHistogram = {
  bins: RentBin[];
  lo: number;
  hi: number;
  step: number;
  n: number;
  median: number;
  rent: number;
  hud: number | null;
  hudOnAxis: boolean;
  below: number;
  above: number;
};
export type TravelRow = {
  id: string;
  label: string;
  walkMin: number;
  bikeMin: number | null;
  walkMiles: number | null;
  bikeMiles: number | null;
};
export type ScoreRow = { key: string; label: string; note: string; score: number | null; ahead: boolean; state: string };

export const RENT_PEER_EXCLUDED: string[];
export const MIN_RENT_PEERS: number;
export const DESTINATION_LABELS: Record<string, string>;
export const SCORE_ROWS: { key: string; label: string; note: string }[];
export function median(values: number[]): number | null;
export function rentPeers(
  homes: { id: string; area: string; beds: number; rent: number }[],
  hidden: Record<string, string>,
  home: { id: string; area: string; beds: number },
): number[];
export function rentHistogram(peers: number[], rent: number, hud?: number | null): RentHistogram | null;
export function axisPercent(hist: Pick<RentHistogram, "lo" | "hi">, value: number): number;
export function priceSentence(hist: RentHistogram, kind: string, area: string): { lead: string; rest: string };
export function travelRows(
  destinations:
    | Record<string, { name: string; walk: { distM: number; min: number } | null; bike: { distM: number; min: number } | null }>
    | undefined,
): { rows: TravelRow[]; maxMin: number };
export function scoreRows(
  ratings: Record<string, { score: number | null; state?: string } | string | undefined> | undefined,
  otherRatings?: Record<string, { score: number | null; state?: string } | string | undefined>,
): ScoreRow[];
