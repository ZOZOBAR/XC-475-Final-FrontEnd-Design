/**
 * Informal area names, not official boundaries.
 *
 * @summary Hand-curated sub-area labels shown on the city map at the neighborhood overview level.
 * Syntax: a map from planning-area id to a list of { id, name, longitude, latitude }; coordinates
 *   are GeoJSON order (longitude first) to match the backend and MapLibre.
 * Logic: these are everyday names people use for parts of each pilot area (West Fens, Oak Square,
 *   Brigham Circle…). The points are approximate centres chosen by hand for label placement; they
 *   carry no data, define no boundary and are not from any official source. Clicking one drops the
 *   map to street level centred there.
 * Connection: CityMap.tsx renders them as pill markers at level 1 and hides them at level 2. The
 *   caveat above is repeated in docs/data-review.md.
 */
export type SubArea = {
  id: string;
  name: string;
  longitude: number;
  latitude: number;
  /**
   * Optional one-line character text shown when the pill is hovered or focused (brief 04 §B11).
   * None is filled in yet: no reviewed, sourced description exists for these informal areas, and
   * writing one here would be invented content. Add text only after the team has reviewed it.
   */
  character?: string;
};
export const subAreas: Record<string, SubArea[]> = {
  fenway: [
    { id: "west-fens", name: "West Fens", longitude: -71.0985, latitude: 42.3428 },
    { id: "east-fens", name: "East Fens", longitude: -71.0905, latitude: 42.3405 },
    { id: "kenmore", name: "Kenmore", longitude: -71.0953, latitude: 42.3487 },
    { id: "the-fens", name: "The Fens", longitude: -71.0945, latitude: 42.3443 },
    { id: "fenway-park", name: "Fenway Park", longitude: -71.0972, latitude: 42.3466 },
    { id: "longwood-edge", name: "Longwood edge", longitude: -71.1015, latitude: 42.3385 },
  ],
  allston: [
    { id: "allston-village", name: "Allston Village", longitude: -71.1318, latitude: 42.3528 },
    { id: "packards-corner", name: "Packard's Corner", longitude: -71.1245, latitude: 42.3519 },
    { id: "lower-allston", name: "Lower Allston", longitude: -71.1295, latitude: 42.3618 },
    { id: "bu-west", name: "BU West", longitude: -71.1165, latitude: 42.3525 },
  ],
  brighton: [
    { id: "brighton-center", name: "Brighton Center", longitude: -71.1525, latitude: 42.3487 },
    { id: "oak-square", name: "Oak Square", longitude: -71.1622, latitude: 42.3528 },
    { id: "cleveland-circle", name: "Cleveland Circle", longitude: -71.1492, latitude: 42.3362 },
    { id: "aberdeen", name: "Aberdeen", longitude: -71.1545, latitude: 42.3405 },
    { id: "north-brighton", name: "North Brighton", longitude: -71.1455, latitude: 42.3588 },
  ],
  "mission-hill": [
    { id: "brigham-circle", name: "Brigham Circle", longitude: -71.1048, latitude: 42.3338 },
    { id: "mission-main", name: "Mission Main", longitude: -71.0985, latitude: 42.3345 },
    { id: "parker-hill", name: "Parker Hill", longitude: -71.1035, latitude: 42.3312 },
    { id: "roxbury-crossing", name: "Roxbury Crossing", longitude: -71.0955, latitude: 42.3313 },
  ],
};
