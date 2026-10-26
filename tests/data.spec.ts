import { test, expect } from "@playwright/test";
import {
  defaultPreferences,
  filterHomes,
  getDemoHomes,
  parsePreferences,
} from "../src/data/demo";
import {
  lab,
  monthlyRows,
  scopedRows,
  typeRows,
} from "../src/data/landlordLab";
import { neighborhoodEvidence } from "../src/data/neighborhoodEvidence";

// Syntax: pure functions can be checked without opening a browser.
// Logic: catch missing areas, incorrect filtering and inconsistent graph totals.
// Connection: these same adapters feed the renter screens and evidence charts.
test("Brighton text parsing preserves unspecified preferences", () => {
  const parsed = parsePreferences("Brighton, under $2,500", defaultPreferences);
  expect(parsed).toEqual({
    ...defaultPreferences,
    area: "Brighton",
    budget: 2500,
  });
  expect(filterHomes(getDemoHomes(), parsed)).toEqual([]);
});

test("housing filters respect every numeric limit without guessing quietness", () => {
  const preferences = {
    ...defaultPreferences,
    budget: 2800,
    beds: 2,
    area: "Brookline",
  };
  expect(
    filterHomes(getDemoHomes(), preferences).map((home) => home.id),
  ).toEqual(["018", "026"]);
  expect(filterHomes(getDemoHomes(), { ...preferences, quiet: false })).toEqual(
    filterHomes(getDemoHomes(), preferences),
  );
});

test("graph totals agree across months and categories for every imported area", () => {
  for (const area of lab.areas) {
    const scope = { area, year: 2026, type: "All types", month: "" };
    const total = scopedRows(scope).reduce((sum, row) => sum + row.count, 0);
    expect(monthlyRows(scope).reduce((sum, row) => sum + row.value, 0)).toBe(
      total,
    );
    expect(typeRows(scope).reduce((sum, row) => sum + row.value, 0)).toBe(
      total,
    );
    expect(
      monthlyRows(scope).every(
        (row) => row.label <= lab.rentSmart.latest.slice(0, 7),
      ),
    ).toBe(true);
    expect(neighborhoodEvidence(area)?.total).toBe(total);
  }
});

test("unsupported geography stays unknown instead of becoming zero", () => {
  expect(neighborhoodEvidence("Brookline")).toBeNull();
  expect(neighborhoodEvidence("Unknown neighborhood")).toBeNull();
});
