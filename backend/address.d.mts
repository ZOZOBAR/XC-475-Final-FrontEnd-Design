/**
 * @summary Types for backend/address.mjs as imported by src/data/buildingLookup.ts.
 * Syntax: `.d.mts` declarations; `Valued` mirrors the evidence convention (value + state).
 * Logic: an index file lists ZIPs and streets; each ZIP file is columns + rows; a Building is one
 *   row with names and states.
 * Connection: keep in step with backend/address.mjs and scripts/build-building-index.mjs.
 */
export type Valued<T> = { value: T | null; state: string; note?: string };
export type ParsedAddress = { number: number | null; street: string; zip: string | null; unit: string | null };
export type BuildingIndex = {
  builtAt: string;
  columns: string[];
  rsByTypeOrder: string[];
  maintenanceWindowStart: string;
  noiseRadiusM: number;
  caveats: string[];
  sources: Record<string, { label: string; sourceUrl?: string; license?: string; period?: string; window?: string }>;
  counts: Record<string, number>;
  zips: Record<string, { buildings: number; bytes: number }>;
  streets: Record<string, string[]>;
};
export type ZipFile = { zip: string; columns: string[]; rows: unknown[][] };
export type Building = {
  id: string;
  address: string;
  street: string;
  numberFrom: number | null;
  numberTo: number | null;
  location: { lat: number; lon: number; precision: string };
  neighborhoodId: string | null;
  buildingType: Valued<string>;
  unitsInBuilding: Valued<number>;
  ownerOfRecord: Valued<string>;
  ownerOccupied: Valued<boolean>;
  yearBuilt: Valued<number>;
  yearRemodeled: Valued<number>;
  heating: Valued<string>;
  airConditioning: Valued<string>;
  parking: Valued<number>;
  buildingBeds: Valued<number>;
  condition: Valued<string>;
  assessedValue: Valued<number>;
  records: { rentsmart: { total: number; byType?: Record<string, number>; latestDate?: string | null; violationsInWindow?: number; violationsSince?: string | null; state: string; note: string } };
  ratings: { maintenance: { score: number | null; state: string; basis?: string }; quiet: { score: number | null; state: string; basis?: string; note?: string } };
  nearby: Record<string, { name?: string | null; kind?: string; distM?: number | null; value?: number; state: string; note?: string }>;
  flags: { type: string; source: string; note: string }[];
};
export function normalizeStreet(name: string): string;
export function parseAddress(input: string): ParsedAddress | null;
export function zipsForStreet(index: BuildingIndex, parsed: ParsedAddress): { zips: string[]; suggestions: string[]; street: string };
export function rowToBuilding(columns: string[], row: unknown[], index?: BuildingIndex): Building;
export function findBuildings(index: BuildingIndex, files: ZipFile[], parsed: ParsedAddress): { parsed: ParsedAddress; matches: Building[]; sameStreet: { id: string; address: string; zip: string }[] };
export function buildingAsEvidence(building: Building, area?: unknown, destinations?: { id: string; name: string; longitude: number; latitude: number }[]): unknown;
export type OtherParcelFile = { builtAt: string; columns: string[]; rows: unknown[][] };
export type OtherParcel = {
  id: string;
  address: string;
  zip: string | null;
  landUse: string | null;
  ownerOfRecord: string | null;
  yearBuilt: number | null;
  reports: number;
  latestReport: string | null;
};
export function findOtherParcels(file: OtherParcelFile | null | undefined, parsed: ParsedAddress | null): OtherParcel[];
