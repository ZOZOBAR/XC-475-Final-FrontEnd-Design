import { pointInBbox, haversineKm, validPoint } from "./geo.mjs";
const unknowns = [
  "Current rent and listing availability unknown.",
  "Reports do not establish repair status, safety or landlord responsibility.",
  "Quietness and travel times unknown.",
];
export class InputError extends Error {}
function filters(url, data) {
  const allowed = [
    "neighborhood",
    "from",
    "to",
    "type",
    "bbox",
    "q",
    "areas",
    "point",
    "destination",
    "area",
    "budget",
    "beds",
    "limit",
    "offset",
  ];
  for (const key of url.searchParams.keys())
    if (!allowed.includes(key))
      throw new InputError("Unsupported filter: " + key);
  const neighborhood = url.searchParams.get("neighborhood");
  if (
    neighborhood &&
    neighborhood !== "brookline" &&
    !data.neighborhoods.features.some((n) => n.properties.id === neighborhood)
  )
    throw new InputError("Unknown neighborhood");
  const from = url.searchParams.get("from") || null,
    to = url.searchParams.get("to") || null;
  for (const date of [from, to])
    if (
      date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date)
    )
      throw new InputError("Use valid YYYY-MM-DD dates");
  if (from && to && from > to) throw new InputError("Date range is reversed");
  const type = url.searchParams.get("type") || null;
  if (type && !data.reports.some((r) => r.type === type))
    throw new InputError("Unknown report type");
  let bbox = null;
  if (url.searchParams.has("bbox")) {
    if (
      url.searchParams
        .get("bbox")
        .split(",")
        .some((v) => !v.trim())
    )
      throw new InputError("Invalid bbox");
    bbox = url.searchParams.get("bbox").split(",").map(Number);
    if (
      bbox.length !== 4 ||
      !validPoint(bbox.slice(0, 2)) ||
      !validPoint(bbox.slice(2)) ||
      bbox[0] > bbox[2] ||
      bbox[1] > bbox[3]
    )
      throw new InputError("Invalid bbox");
  }
  return { neighborhood, from, to, type, bbox };
}
export function evidence(data, f) {
  const covered = !f.neighborhood || data.coverage.includes(f.neighborhood);
  const rows = data.reports.filter(
    (r) =>
      (!f.neighborhood || r.neighborhoodId === f.neighborhood) &&
      (!f.from || r.date >= f.from) &&
      (!f.to || r.date <= f.to) &&
      (!f.type || r.type === f.type),
  );
  const counts = (key) =>
    [
      ...rows.reduce(
        (m, r) => m.set(key(r), (m.get(key(r)) || 0) + 1),
        new Map(),
      ),
    ]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, value]) => ({ label, value }));
  const dates = data.reports
    .filter((r) => !f.neighborhood || r.neighborhoodId === f.neighborhood)
    .map((r) => r.date)
    .sort();
  return {
    capturedAt: data.capturedAt,
    filters: f,
    coverage: covered
      ? "Source records available"
      : "Unknown: neighborhood outside imported evidence coverage",
    period: { earliest: dates[0] ?? null, latest: dates.at(-1) ?? null },
    count: covered ? rows.length : null,
    monthly: covered ? counts((r) => r.date.slice(0, 7)) : [],
    types: covered ? counts((r) => r.type) : [],
    unit: "RentSmart source records, not unique incidents or properties",
    sources: data.sources.filter((s) => s.id === "rentsmart"),
    unknowns,
  };
}
export function route(url, data) {
  const f = filters(url, data),
    path = url.pathname;
  const props = data.properties.filter(
    (p) =>
      (!f.neighborhood || p.neighborhoodId === f.neighborhood) &&
      (!f.bbox || pointInBbox([p.longitude, p.latitude], f.bbox)),
  );
  const amenities = data.amenities.filter(
    (p) =>
      (!f.neighborhood || p.neighborhoodId === f.neighborhood) &&
      (!f.bbox || pointInBbox([p.longitude, p.latitude], f.bbox)),
  );
  if (path === "/api/listings" || path.startsWith("/api/listings/")) {
    const snapshot = data.listings;
    if (!snapshot) return null;
    if (path.startsWith("/api/listings/")) {
      const home = snapshot.homes.find((h) => h.id === path.slice(14));
      return home
        ? {
            home,
            source: snapshot.source,
            sourceUrl: snapshot.sourceUrl,
            period: snapshot.period,
            coverage: snapshot.coverage,
          }
        : null;
    }
    const numeric = (key, fallback, max) => {
      const raw = url.searchParams.get(key);
      if (raw === null) return fallback;
      if (!raw.trim()) throw new InputError("Invalid " + key);
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > max)
        throw new InputError("Invalid " + key);
      return n;
    };
    const budget = numeric("budget", 100000, 100000),
      beds = numeric("beds", 0, 10),
      limit = numeric("limit", 100, 100),
      offset = numeric("offset", 0, 10000);
    if (
      !Number.isInteger(beds) ||
      !Number.isInteger(limit) ||
      !Number.isInteger(offset) ||
      limit < 1
    )
      throw new InputError("Invalid pagination or bedroom count");
    const matches = snapshot.homes.filter(
      (h) =>
        h.rent <= budget &&
        h.beds >= beds &&
        (!f.neighborhood ||
          h.area.toLowerCase().replaceAll(" ", "-") === f.neighborhood) &&
        (!f.bbox ||
          pointInBbox([h.listing.longitude, h.listing.latitude], f.bbox)),
    );
    return {
      ...snapshot,
      homes: matches.slice(offset, offset + limit),
      total: matches.length,
      offset,
      nextOffset: offset + limit < matches.length ? offset + limit : null,
    };
  }
  if (path === "/api/health")
    return {
      status: "ok",
      snapshot: data.capturedAt,
      schemaVersion: data.schemaVersion,
      listingPeriod: data.listings?.period ?? null,
      listingExamples: data.listings?.homes.length ?? 0,
    };
  if (path === "/api/map")
    return {
      capturedAt: data.capturedAt,
      sources: data.sources,
      neighborhoods: data.neighborhoods,
      properties: props,
      amenities,
      coverage: data.coverage,
    };
  if (path === "/api/neighborhoods")
    return {
      capturedAt: data.capturedAt,
      items: data.neighborhoods.features.map((n) => ({
        ...n.properties,
        bbox: n.bbox,
        evidenceAvailable: data.coverage.includes(n.properties.id),
      })),
    };
  if (path === "/api/charts") return evidence(data, f);
  if (path === "/api/geocode") {
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    if (q.length < 3 || q.length > 100)
      throw new InputError("Address search needs 3–100 characters");
    return {
      items: props
        .filter((p) => p.address.toLowerCase().includes(q))
        .slice(0, 20),
      coverage:
        "Search of imported report-derived addresses only; not a general geocoder",
    };
  }
  if (path === "/api/distance") {
    const a = (url.searchParams.get("point") || "").split(",").map(Number),
      b = (url.searchParams.get("destination") || "").split(",").map(Number);
    if (!validPoint(a) || !validPoint(b))
      throw new InputError("Use longitude,latitude pairs");
    return {
      kilometers: haversineKm(a, b),
      method: "Great-circle straight-line approximation",
      travelMinutes: null,
      route: null,
    };
  }
  const match = path.match(/^\/api\/neighborhoods\/([a-z0-9-]+)$/);
  if (match) {
    const n = data.neighborhoods.features.find(
      (n) => n.properties.id === match[1],
    );
    if (!n && match[1] !== "brookline") return null;
    return {
      ...(n?.properties ?? { id: "brookline", name: "Brookline" }),
      bbox: n?.bbox ?? null,
      evidence: evidence(data, { ...f, neighborhood: match[1] }),
      properties: data.properties.filter((p) => p.neighborhoodId === match[1]),
      amenities: data.amenities.filter((p) => p.neighborhoodId === match[1]),
      housing: {
        availableListings: null,
        currentRent: null,
        coverage: "No approved live housing feed connected",
      },
      sources: data.sources,
      unknowns,
    };
  }
  if (path === "/api/compare") {
    const ids = (url.searchParams.get("areas") || "").split(",");
    if (
      ids.length < 2 ||
      ids.length > 4 ||
      new Set(ids).size !== ids.length ||
      ids.some(
        (id) =>
          id !== "brookline" &&
          !data.neighborhoods.features.some((n) => n.properties.id === id),
      )
    )
      throw new InputError("Choose 2–4 different neighborhood IDs");
    return {
      items: ids.map((id) => ({
        id,
        ...evidence(data, { ...f, neighborhood: id }),
      })),
      warning:
        "Different coverage and exposure: raw counts do not rank neighborhood quality.",
    };
  }
  if (path === "/api/fit")
    return {
      items: data.neighborhoods.features.map((n) => ({
        id: n.properties.id,
        name: n.properties.name,
        selected: n.properties.id === url.searchParams.get("area"),
        basis:
          "Explicit neighborhood preference only; no inferred safety, rent, quietness or commute score.",
        unknowns,
      })),
    };
  const property = path.match(/^\/api\/properties\/(.+)$/);
  if (property) {
    const p = data.properties.find(
      (p) => p.id === decodeURIComponent(property[1]),
    );
    return p
      ? {
          ...p,
          sources: data.sources.filter((s) => s.id === p.sourceId),
          unknowns,
        }
      : null;
  }
  return null;
}
