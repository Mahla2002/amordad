import type { Feature, Polygon } from "geojson";
import { growingMonths } from "./calendar";
import type {
  Blueprint,
  LandUse,
  MonthlyClimate,
  PlantPlacement,
  Priority,
  SiteAssessment,
  Species,
  WateringMonth,
} from "./types";

type XY = [number, number];

/** Share of rainfall that plants can actually use (FAO rule of thumb for arid climates). */
export const EFFECTIVE_RAIN = 0.7;
/** Crop coefficient of a cool-season lawn, the usual comparison in Iranian cities. */
export const LAWN_KC = 0.8;
const MAX_CANDIDATES = 20000;

export type LayoutId = "natural" | "grid" | "triangular" | "perimeter" | "clusters" | "avenue";
export const LAYOUTS: LayoutId[] = ["natural", "grid", "triangular", "perimeter", "clusters", "avenue"];

/** Local metric projection around a reference point; accurate enough for sites up to a few kilometres across. */
export function makeProjection([lon0, lat0]: XY) {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  return {
    toXY: ([lon, lat]: XY): XY => [(lon - lon0) * kx, (lat - lat0) * ky],
    toLonLat: ([x, y]: XY): XY => [lon0 + x / kx, lat0 + y / ky],
  };
}

export function pointInRing([x, y]: XY, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment([px, py]: XY, [ax, ay]: XY, [bx, by]: XY): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function distToLine(p: XY, line: XY[]): number {
  let d = Infinity;
  for (let i = 0; i < line.length - 1; i++) d = Math.min(d, distToSegment(p, line[i], line[i + 1]));
  return d;
}

interface Candidate {
  xy: XY;
  edge: number;
  /** 0..1, higher on the south and west of the site, where shade blocks the strongest sun (northern hemisphere). */
  sunSide: number;
}

function bounds(ring: XY[]) {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

function candidates(ring: XY[], step: number): Candidate[] {
  const { minX, maxX, minY, maxY } = bounds(ring);
  const w = maxX - minX || 1;
  const h = maxY - minY || 1;
  const s = Math.max(step, Math.sqrt((w * h) / MAX_CANDIDATES));
  const out: Candidate[] = [];
  for (let x = minX + s / 2; x < maxX; x += s) {
    for (let y = minY + s / 2; y < maxY; y += s) {
      const xy: XY = [x, y];
      if (!pointInRing(xy, ring)) continue;
      out.push({ xy, edge: distToLine(xy, ring), sunSide: ((maxY - y) / h + (maxX - x) / w) / 2 });
    }
  }
  return out;
}

/** Area that each grid candidate stands for. */
function cellArea(cands: Candidate[]): number {
  if (cands.length < 2) return 1;
  let d = Infinity;
  const [x0, y0] = cands[0].xy;
  for (let i = 1; i < Math.min(cands.length, 50); i++) d = Math.min(d, Math.hypot(cands[i].xy[0] - x0, cands[i].xy[1] - y0));
  return Number.isFinite(d) && d > 0 ? d * d : 1;
}

export const canopyArea = (s: Species) => Math.PI * (s.canopyDiameterM / 2) ** 2;
/** Ground each plant occupies in a bed (crops) or under its crown (others). */
export const plantArea = (s: Species) => (s.form === "crop" ? s.spacingM ** 2 : canopyArea(s));
const isBed = (s: Species) => s.form === "groundcover" || s.form === "crop";

// ---------------------------------------------------------------------------------------------------------------
// Land use: open areas and paths that planting keeps clear.

export interface SiteFeatures {
  paths: { line: XY[]; widthM: number }[];
  open: XY[][];
}

function ringCentre(ring: XY[]): XY {
  const pts = ring.slice(0, -1).length ? ring.slice(0, -1) : ring;
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}
const scaleRing = (ring: XY[], c: XY, f: number): XY[] => ring.map(([x, y]) => [c[0] + (x - c[0]) * f, c[1] + (y - c[1]) * f]);

export function siteFeatures(ring: XY[], landUse: LandUse = "residential", priorities: Priority[] = [], layout?: LayoutId): SiteFeatures {
  const c = ringCentre(ring);
  const { minX, maxX, minY, maxY } = bounds(ring);
  const wide = maxX - minX >= maxY - minY;
  const axis = (along: boolean): XY[] =>
    along === wide
      ? [
          [minX - 1, c[1]],
          [maxX + 1, c[1]],
        ]
      : [
          [c[0], minY - 1],
          [c[0], maxY + 1],
        ];
  const f: SiteFeatures = { paths: [], open: [] };
  switch (landUse) {
    case "playground":
      f.open.push(scaleRing(ring, c, 0.6));
      break;
    case "hospital":
      f.open.push(scaleRing(ring, c, 0.3));
      f.paths.push({ line: axis(true), widthM: 3 }, { line: axis(false), widthM: 3 });
      break;
    case "commercial":
      f.open.push(scaleRing(ring, c, 0.35));
      f.paths.push({ line: axis(true), widthM: 5 });
      break;
    case "residential":
      f.open.push(scaleRing(ring, c, 0.42));
      break;
    case "agricultural":
      f.paths.push({ line: axis(true), widthM: 3 });
      break;
    case "park":
      f.open.push(scaleRing(ring, c, 0.3));
      f.paths.push({ line: scaleRing(ring, c, 0.66), widthM: 2.5 });
      break;
  }
  if (priorities.includes("recreation") && !f.open.length) f.open.push(scaleRing(ring, c, 0.4));
  if ((priorities.includes("paths") || layout === "avenue") && !f.paths.length)
    f.paths.push({ line: layout === "avenue" ? axis(true) : scaleRing(ring, c, 0.66), widthM: 2.5 });
  return f;
}

function blockedBy(f: SiteFeatures, xy: XY, r: number): boolean {
  if (f.open.some((poly) => pointInRing(xy, poly))) return true;
  return f.paths.some((p) => distToLine(xy, p.line) < p.widthM / 2 + Math.max(0.75, r * 0.5));
}

// ---------------------------------------------------------------------------------------------------------------
// Placement

interface Disc {
  xy: XY;
  r: number;
}
interface Placed {
  xy: XY;
  species: Species;
}

interface LayerOptions {
  /** Lower first. */
  order: (c: Candidate) => number;
  allow?: (c: Candidate, r: number) => boolean;
  /** Stop once this much canopy is placed (auto counts only). */
  targetAreaM2?: number;
  /** Multiplier on the sum of radii that two crowns of this layer must keep apart. */
  packing: number;
  /** Spread the layer over the site in proportion to its target share. */
  spread: boolean;
}

/**
 * Places one layer (trees or shrubs). With `counts`, each species is placed until its count is reached;
 * without, species take turns until the target canopy area is covered.
 */
function placeLayer(
  cands: Candidate[],
  species: Species[],
  counts: Record<string, number> | null,
  occupied: Disc[],
  avoidUnder: Disc[],
  features: SiteFeatures,
  opts: LayerOptions,
): Placed[] {
  const placed: Placed[] = [];
  if (!species.length) return placed;
  let spread = 1;
  if (opts.spread && opts.targetAreaM2 != null) {
    // With discs on a near-hexagonal grid, cover ~ 1 / spread^2, so spread = sqrt(1 / target share).
    const free = Math.max(1, cands.length);
    const share = Math.min(1, opts.targetAreaM2 / (free * cellArea(cands)));
    spread = Math.max(1, Math.sqrt(1 / Math.max(share, 0.05)));
  }
  if (counts && opts.spread) {
    const want = species.reduce((s, sp) => s + (counts[sp.id] ?? 0) * canopyArea(sp), 0);
    const share = Math.min(1, want / (Math.max(1, cands.length) * cellArea(cands)));
    spread = Math.max(1, Math.min(spread, Math.sqrt(1 / Math.max(share, 0.05))));
  }
  const left: Record<string, number> = {};
  if (counts) for (const s of species) left[s.id] = counts[s.id] ?? 0;
  const layer: Disc[] = [];
  let covered = 0;
  let turn = 0;
  const ordered = [...cands].sort((a, b) => opts.order(a) - opts.order(b));
  for (const c of ordered) {
    if (!counts && opts.targetAreaM2 != null && covered >= opts.targetAreaM2) break;
    let sp: Species | undefined;
    if (counts) {
      const pending = species.filter((s) => left[s.id] > 0);
      if (!pending.length) break;
      sp = pending[turn % pending.length];
    } else sp = species[turn % species.length];
    const r = sp.canopyDiameterM / 2;
    if (c.edge < Math.min(r * 0.5, 1.5)) continue;
    if (opts.allow && !opts.allow(c, r)) continue;
    if (blockedBy(features, c.xy, r)) continue;
    if (avoidUnder.some((o) => Math.hypot(o.xy[0] - c.xy[0], o.xy[1] - c.xy[1]) < o.r)) continue;
    if (occupied.some((o) => Math.hypot(o.xy[0] - c.xy[0], o.xy[1] - c.xy[1]) < (o.r + r) * 0.9)) continue;
    if (layer.some((o) => Math.hypot(o.xy[0] - c.xy[0], o.xy[1] - c.xy[1]) < (o.r + r) * opts.packing * spread)) continue;
    placed.push({ xy: c.xy, species: sp });
    layer.push({ xy: c.xy, r });
    covered += canopyArea(sp);
    if (counts) left[sp.id]--;
    turn++;
  }
  occupied.push(...layer);
  return placed;
}

/**
 * Orchard rows: rows run east–west from the south edge northwards. Each row holds one species at its own planting
 * distance, and species take whole rows in turn (the one furthest behind its share goes next), ordered by water need,
 * so neighbouring rows of one species can share an irrigation line. Triangular layouts shift every other row by half
 * a space and bring rows closer (√3/2 of the spacing).
 */
function placeRows(
  ring: XY[],
  species: Species[],
  counts: Record<string, number> | null,
  occupied: Disc[],
  features: SiteFeatures,
  triangular: boolean,
): Placed[] {
  const placed: Placed[] = [];
  if (!species.length) return placed;
  const { minX, maxX, minY, maxY } = bounds(ring);
  const rowK = triangular ? Math.sqrt(3) / 2 : 1;
  const waterRank = { very_low: 0, low: 1, medium: 2, high: 3 } as const;
  const sorted = [...species].sort((a, b) => waterRank[a.waterNeed] - waterRank[b.waterNeed]);
  const left: Record<string, number> = {};
  const area: Record<string, number> = {};
  for (const s of sorted) {
    left[s.id] = counts ? (counts[s.id] ?? 0) : Infinity;
    area[s.id] = 0;
  }
  const rowsOf: Record<string, number> = {};
  let y = minY;
  let prevHalf = 0;
  let guard = 0;
  while (guard++ < 5000) {
    const pending = sorted.filter((s) => left[s.id] > 0);
    if (!pending.length) break;
    // The species with the least ground so far gets the next row (ties keep water-need order).
    const sp = pending.reduce((best, s) => (area[s.id] < area[best.id] - 1e-6 ? s : best), pending[0]);
    const s = Math.max(0.3, sp.spacingM);
    const half = (s * rowK) / 2;
    const yRow = y + (prevHalf === 0 ? half : prevHalf + half);
    if (yRow > maxY) break;
    const r = sp.canopyDiameterM / 2;
    const offset = triangular && (rowsOf[sp.id] ?? 0) % 2 ? s / 2 : 0;
    let n = 0;
    for (let x = minX + s / 2 + offset; x < maxX && left[sp.id] > 0; x += s) {
      const xy: XY = [x, yRow];
      if (!pointInRing(xy, ring)) continue;
      if (distToLine(xy, ring) < Math.min(r * 0.5, 1.5)) continue;
      if (blockedBy(features, xy, r)) continue;
      if (occupied.some((o) => Math.hypot(o.xy[0] - x, o.xy[1] - yRow) < (o.r + r) * 0.9)) continue;
      if (placed.some((o) => Math.hypot(o.xy[0] - x, o.xy[1] - yRow) < (o.species.spacingM + s) * 0.45 * rowK)) continue;
      placed.push({ xy, species: sp });
      left[sp.id]--;
      n++;
    }
    rowsOf[sp.id] = (rowsOf[sp.id] ?? 0) + 1;
    // Rows that fall on a path or outside the plot do not count against the species' share.
    area[sp.id] += n * s * s * rowK + (n === 0 ? 1e-3 : 0);
    y = yRow;
    prevHalf = half;
  }
  occupied.push(...placed.map((p) => ({ xy: p.xy, r: p.species.canopyDiameterM / 2 })));
  return placed;
}

/** Cluster centres spread over the plantable area by farthest-point sampling, starting on the sunny side. */
function clusterCentres(cands: Candidate[], features: SiteFeatures, areaM2: number): XY[] {
  const free = cands.filter((c) => !blockedBy(features, c.xy, 1) && c.edge > 2);
  if (!free.length) return [];
  const k = Math.max(2, Math.min(8, Math.round(areaM2 / 450)));
  const first = [...free].sort((a, b) => b.sunSide - a.sunSide || b.edge - a.edge)[0];
  const centres: XY[] = [first.xy];
  const step = Math.max(1, Math.floor(free.length / 3000));
  while (centres.length < k) {
    let best: XY | null = null;
    let bestD = -1;
    for (let i = 0; i < free.length; i += step) {
      const d = Math.min(...centres.map((c) => Math.hypot(c[0] - free[i].xy[0], c[1] - free[i].xy[1])));
      if (d > bestD) {
        bestD = d;
        best = free[i].xy;
      }
    }
    if (!best) break;
    centres.push(best);
  }
  return centres;
}

// ---------------------------------------------------------------------------------------------------------------
// Water

export function wateringSchedule(climate: MonthlyClimate[], species: Species[]): WateringMonth[] {
  const growing = new Map(species.map((s) => [s.id, new Set(growingMonths(s, climate))]));
  return climate.map((m) => {
    const litresPerPlant: Record<string, number> = {};
    for (const s of species) {
      const net = Math.max(0, m.et0Mm * s.cropCoefficient - EFFECTIVE_RAIN * m.precipitationMm);
      litresPerPlant[s.id] = growing.get(s.id)!.has(m.month) ? Math.round(net * plantArea(s)) : 0;
    }
    const netDaily = Math.max(0, m.et0Mm - EFFECTIVE_RAIN * m.precipitationMm) / 30;
    const intervalDays = netDaily > 6 ? 7 : netDaily > 4 ? 10 : netDaily > 2 ? 14 : netDaily > 0.5 ? 21 : null;
    return { month: m.month, litresPerPlant, intervalDays };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Plans

/** Existing plants block space in the layout; pass their current canopy radius. */
export interface Obstacle {
  position: [number, number];
  radiusM: number;
}

export interface PlanOptions {
  layout?: LayoutId;
  /** Plants per species; species missing from the map get a count from the available space. */
  counts?: Record<string, number>;
  obstacles?: Obstacle[];
}

/** Default bed area for groundcovers and crops when no count is given. */
export function defaultBedM2(site: SiteAssessment, s: Species, palette: Species[]): number {
  const beds = palette.filter((p) => isBed(p) && p.form === s.form);
  const farming = site.answers.goals.includes("agriculture") || site.answers.landUse === "agricultural";
  const share = s.form === "crop" ? (farming ? 0.25 : 0.1) : 0.15;
  return (share * site.areaM2) / Math.max(1, beds.length);
}

export function buildBlueprint(
  site: SiteAssessment,
  palette: Species[],
  obstaclesOrOptions: Obstacle[] | PlanOptions = [],
): Blueprint {
  const opts: PlanOptions = Array.isArray(obstaclesOrOptions) ? { obstacles: obstaclesOrOptions } : obstaclesOrOptions;
  const layout = opts.layout ?? "natural";
  const given = opts.counts ?? {};
  const obstacles = opts.obstacles ?? [];
  const proj = makeProjection(site.centroid);
  const ring = (site.boundary as Feature<Polygon>).geometry.coordinates[0].map((p) => proj.toXY(p as XY));
  const features = siteFeatures(ring, site.answers.landUse, site.answers.priorities, layout);
  const trees = palette.filter((s) => s.form === "tree");
  const shrubs = palette.filter((s) => s.form === "shrub");
  const beds = palette.filter(isBed);
  const woody = palette.filter((s) => !isBed(s));
  const minDiam = Math.min(...woody.map((s) => s.canopyDiameterM), 4);
  const maxDiam = Math.max(...trees.map((s) => s.canopyDiameterM), ...shrubs.map((s) => s.canopyDiameterM), 2);
  const cands = candidates(ring, Math.max(0.5, minDiam / 2));
  const occupied: Disc[] = obstacles.map((o) => ({ xy: proj.toXY(o.position), r: o.radiusM }));

  const layerCounts = (list: Species[]) => (list.every((s) => given[s.id] != null) ? given : null);
  // Mixed explicit and automatic counts: automatic species get no explicit limit in the explicit pass.
  const treeCounts = layerCounts(trees);
  const shrubCounts = layerCounts(shrubs);

  const greenGoal = site.answers.goals.includes("greenery") || site.answers.goals.includes("air");
  const treeTarget = (greenGoal ? 0.45 : 0.35) * site.areaM2;
  const sun = (c: Candidate) => -c.sunSide * 1000 + c.edge;

  let treePlaced: Placed[] = [];
  let shrubPlaced: Placed[] = [];
  if (layout === "grid" || layout === "triangular") {
    treePlaced = placeRows(ring, trees, treeCounts, occupied, features, layout === "triangular");
    const treeDiscs = treePlaced.map((t) => ({ xy: t.xy, r: t.species.canopyDiameterM / 2 }));
    // Shrubs form a hedgerow and windbreak around the orchard.
    shrubPlaced = placeLayer(cands, shrubs, shrubCounts, occupied, treeDiscs, features, {
      order: (c) => c.edge * 100 - c.sunSide,
      allow: (c) => c.edge <= Math.max(2.5, maxDiam),
      packing: 0.95,
      spread: false,
      targetAreaM2: shrubCounts ? undefined : 0.15 * site.areaM2,
    });
  } else {
    let treeOpts: LayerOptions;
    let shrubOrder: (c: Candidate) => number = sun;
    if (layout === "perimeter") {
      treeOpts = {
        order: (c) => c.edge * 100 - c.sunSide,
        allow: (c) => c.edge <= Math.max(maxDiam * 1.6, 6),
        packing: 0.9,
        spread: false,
      };
      shrubOrder = (c) => c.edge * 100 - c.sunSide;
    } else if (layout === "clusters") {
      const centres = clusterCentres(cands, features, site.areaM2);
      const dc = (c: Candidate) => Math.min(...centres.map((p) => Math.hypot(p[0] - c.xy[0], p[1] - c.xy[1])));
      treeOpts = { order: dc, packing: 0.75, spread: false, targetAreaM2: treeTarget };
      shrubOrder = dc;
    } else if (layout === "avenue") {
      const dp = (c: Candidate) => Math.min(...features.paths.map((p) => distToLine(c.xy, p.line) - p.widthM / 2));
      treeOpts = { order: dp, allow: (c) => dp(c) <= maxDiam * 1.3, packing: 0.95, spread: false };
      shrubOrder = dp;
    } else {
      treeOpts = { order: sun, packing: 0.9, spread: true, targetAreaM2: treeTarget };
    }
    if (treeCounts) {
      delete treeOpts.targetAreaM2;
      // Rows along edges or paths may not hold every requested tree: place the rest naturally afterwards.
      if (layout === "perimeter" || layout === "avenue") {
        treePlaced = placeLayer(cands, trees, treeCounts, occupied, [], features, treeOpts);
        const rest: Record<string, number> = {};
        for (const s of trees) rest[s.id] = (treeCounts[s.id] ?? 0) - treePlaced.filter((p) => p.species === s).length;
        treePlaced.push(...placeLayer(cands, trees, rest, occupied, [], features, { order: sun, packing: 0.9, spread: false }));
      } else treePlaced = placeLayer(cands, trees, treeCounts, occupied, [], features, treeOpts);
    } else treePlaced = placeLayer(cands, trees, null, occupied, [], features, treeOpts);
    const treeDiscs = treePlaced.map((t) => ({ xy: t.xy, r: t.species.canopyDiameterM / 2 }));
    shrubPlaced = placeLayer(cands, shrubs, shrubCounts, occupied, treeDiscs, features, {
      order: shrubOrder,
      packing: 0.9,
      spread: layout === "natural",
      targetAreaM2: shrubCounts ? undefined : 0.15 * site.areaM2,
    });
  }

  const placements: PlantPlacement[] = [...treePlaced, ...shrubPlaced].map((p, i) => ({
    id: `p${i + 1}`,
    speciesId: p.species.id,
    position: proj.toLonLat(p.xy),
    canopyRadiusM: p.species.canopyDiameterM / 2,
  }));

  const counts: Record<string, number> = {};
  for (const p of placements) counts[p.speciesId] = (counts[p.speciesId] ?? 0) + 1;
  const bedsM2: Record<string, number> = {};
  for (const g of beds) {
    const n = given[g.id] ?? Math.max(1, Math.round(defaultBedM2(site, g, palette) / plantArea(g)));
    counts[g.id] = n;
    bedsM2[g.id] = Math.round(n * plantArea(g));
  }

  const coveredM2 = placements.reduce((s, p) => s + Math.PI * p.canopyRadiusM ** 2, 0);
  const watering = wateringSchedule(site.climate, palette);
  const annualLitres = watering.reduce(
    (sum, m) => sum + palette.reduce((s, sp) => s + (m.litresPerPlant[sp.id] ?? 0) * (counts[sp.id] ?? 0), 0),
    0,
  );
  const lawnAnnualLitres = Math.round(
    site.climate.reduce((s, m) => s + Math.max(0, m.et0Mm * LAWN_KC - EFFECTIVE_RAIN * m.precipitationMm) * site.areaM2, 0),
  );

  return {
    placements,
    counts,
    canopyCoverPct: site.areaM2 ? Math.min(100, Math.round((coveredM2 / site.areaM2) * 100)) : 0,
    watering,
    annualLitres,
    lawnAnnualLitres,
    layout,
    bedsM2,
    features: {
      paths: features.paths.map((p) => ({ line: p.line.map((xy) => proj.toLonLat(xy)), widthM: p.widthM })),
      open: features.open.map((poly) => poly.map((xy) => proj.toLonLat(xy))),
    },
  };
}
