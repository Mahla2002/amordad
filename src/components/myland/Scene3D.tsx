"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { distToLine, makeProjection, pointInRing } from "@/lib/blueprint";
import { growingMonths, leafState, seasonOf, type LeafState } from "@/lib/calendar";
import { crops } from "@/lib/data";
import { sizeAt, type PlantInstance } from "@/lib/forecast";
import type { CrownShape, MonthlyClimate, Species } from "@/lib/types";

export type Season = "spring" | "summer" | "autumn" | "winter";
type XY = [number, number];

const SKY: Record<Season, string> = { spring: "#e8f0e2", summer: "#f4ecda", autumn: "#efe3d0", winter: "#e6e9ec" };
const GROUND: Record<Season, string> = { spring: "#cfd39a", summer: "#e0cfa2", autumn: "#d8c296", winter: "#d4cbbb" };
const GROUNDCOVER: Record<Season, string> = { spring: "#7fae5a", summer: "#8aa65a", autumn: "#a59a55", winter: "#8f9474" };
const SOIL = "#a8865e";

/** Deterministic Park-Miller generator, so plants keep their look between renders. */
function seededRandom(start: number) {
  let seed = Math.max(1, Math.floor(start) % 2147483646);
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7);

/**
 * Crown templates: blobs as [x, y, z, size] in crown units (x, z relative to crown radius, y from crown base (0) to
 * top (1), size relative to radius). Several overlapping blobs read as a real crown instead of a single ball.
 */
const TEMPLATES: Partial<Record<CrownShape, [number, number, number, number][]>> = {
  round: [
    [0, 0.5, 0, 0.72],
    [0.45, 0.42, 0.1, 0.52],
    [-0.4, 0.45, 0.25, 0.52],
    [0.1, 0.42, -0.45, 0.5],
    [-0.2, 0.4, -0.3, 0.48],
    [0.05, 0.82, 0.05, 0.48],
  ],
  oval: [
    [0, 0.3, 0, 0.62],
    [0, 0.58, 0, 0.66],
    [0.3, 0.45, 0.2, 0.45],
    [-0.28, 0.5, -0.2, 0.45],
    [0, 0.85, 0, 0.42],
  ],
  spreading: [
    [0, 0.55, 0, 0.6],
    [0.62, 0.42, 0, 0.46],
    [-0.6, 0.45, 0.1, 0.46],
    [0.25, 0.42, 0.6, 0.46],
    [-0.25, 0.4, -0.6, 0.46],
    [0.4, 0.5, -0.45, 0.42],
    [-0.42, 0.5, 0.45, 0.42],
    [0, 0.85, 0, 0.42],
  ],
  vase: [
    [0.5, 0.6, 0, 0.45],
    [-0.5, 0.62, 0.1, 0.45],
    [0.1, 0.6, 0.5, 0.45],
    [-0.1, 0.58, -0.5, 0.45],
    [0, 0.85, 0, 0.45],
  ],
  umbrella: [
    [0, 0.55, 0, 0.6],
    [0.6, 0.45, 0, 0.42],
    [-0.6, 0.45, 0, 0.42],
    [0, 0.45, 0.6, 0.42],
    [0, 0.45, -0.6, 0.42],
    [0.42, 0.5, 0.42, 0.38],
    [-0.42, 0.5, -0.42, 0.38],
  ],
  weeping: [
    [0, 0.7, 0, 0.6],
    [0.55, 0.4, 0, 0.42],
    [-0.55, 0.42, 0.1, 0.42],
    [0.1, 0.38, 0.55, 0.42],
    [-0.1, 0.4, -0.55, 0.42],
    [0.35, 0.18, 0.35, 0.32],
    [-0.35, 0.2, -0.35, 0.32],
  ],
  shrub: [
    [0, 0.45, 0, 0.7],
    [0.45, 0.35, 0.15, 0.55],
    [-0.4, 0.35, -0.2, 0.55],
    [0.05, 0.4, 0.45, 0.5],
  ],
  vine: [
    [-0.6, 0.5, 0, 0.45],
    [0, 0.55, 0, 0.5],
    [0.6, 0.5, 0, 0.45],
  ],
};
/** Vertical squash of blobs per shape. */
const SQUASH: Partial<Record<CrownShape, number>> = { umbrella: 0.55, spreading: 0.8, weeping: 1.2, vine: 0.8, shrub: 0.85 };
/** Share of height that is bare trunk. */
const TRUNK: Partial<Record<CrownShape, number>> = {
  round: 0.33,
  oval: 0.25,
  spreading: 0.3,
  vase: 0.38,
  umbrella: 0.55,
  weeping: 0.25,
  columnar: 0.06,
  conical: 0.12,
  palm: 0.88,
  shrub: 0.05,
  vine: 0.45,
};

function shapeOf(s: Species): CrownShape {
  const shape = s.phenology?.shape ?? (s.form === "tree" ? "round" : "shrub");
  return s.form !== "tree" && !["vine", "shrub"].includes(shape) ? "shrub" : shape;
}

/** Leaf colour of the healthy plant in summer. */
function leafColor(s: Species): string {
  if (s.id.startsWith("citrus")) return "#2c6733";
  if (["olea-europaea", "elaeagnus-angustifolia", "tamarix-ramosissima", "tamarix-aphylla", "hippophae-rhamnoides", "perovskia-abrotanoides", "artemisia-sieberi", "salvia-rosmarinus"].includes(s.id))
    return "#7d906c";
  if (s.leafHabit === "evergreen") return s.form === "tree" ? "#2f5b3a" : "#4b7647";
  return s.form === "tree" ? "#3f7a3f" : "#5a8a49";
}

interface Look {
  state: LeafState;
  /** Foliage colour, or null when there are no leaves. */
  foliage: string | null;
  autumn: string | null;
  blossom: string | null;
  fruit: string | null;
  /** 0..1, how full the crown looks (thin when leaves are just opening or falling). */
  density: number;
}

function lookOf(s: Species, month: number, climate: MonthlyClimate[], age: number): Look {
  const state = leafState(s, month, climate);
  const ph = s.phenology;
  const blossom = ph?.blossom.includes(month) ? ph.blossomColor : null;
  const crop = s.crop ? crops[s.crop] : undefined;
  const bearing = crop ? age >= Math.max(1, crop.firstBearing) : age >= 5;
  const fruit = bearing && ph?.fruit.includes(month) ? ph.fruitColor : null;
  // Just leafing out: the month before was bare.
  const prev = leafState(s, month === 1 ? 12 : month - 1, climate);
  const fresh = state === "leaf" && prev === "bare";
  const base = leafColor(s);
  if (state === "bare") return { state, foliage: null, autumn: null, blossom, fruit, density: 0 };
  if (state === "autumn") return { state, foliage: ph?.autumnColor ?? "#c9952f", autumn: ph?.autumnColor ?? "#c9952f", blossom: null, fruit, density: 0.8 };
  const winterDull = s.leafHabit === "evergreen" && seasonOf(month) === "winter";
  return {
    state,
    foliage: fresh ? "#8cbf5f" : winterDull ? shade(base, -0.08) : base,
    autumn: null,
    blossom,
    fruit,
    // Early-blossoming trees flower before the leaves fill in.
    density: fresh ? (blossom ? 0.45 : 0.7) : 1,
  };
}

function shade(hex: string, amount: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

interface Props {
  plants: PlantInstance[];
  groundcover: { species: Species; count: number }[];
  boundary: [number, number][];
  centroid: [number, number];
  year: number;
  month: number;
  climate: MonthlyClimate[];
  features?: { paths: { line: [number, number][]; widthM: number }[]; open: [number, number][][] };
  bedsM2: Record<string, number>;
  labels: {
    planned: string;
    existing: string;
    age: string;
    height: string;
    canopy: string;
    yrs: string;
    blossom: string;
    fruit: string;
    bare: string;
  };
  lang: "fa" | "en";
}

export default function Scene3D(props: Props) {
  const season = seasonOf(props.month) as Season;
  const proj = useMemo(() => makeProjection(props.centroid), [props.centroid]);
  const ring = useMemo(() => props.boundary.map((p) => proj.toXY(p)), [props.boundary, proj]);
  const size = useMemo(() => {
    const xs = ring.map((p) => p[0]);
    const ys = ring.map((p) => p[1]);
    return Math.max(20, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }, [ring]);
  const features = useMemo(
    () => ({
      paths: (props.features?.paths ?? []).map((p) => ({ line: p.line.map((q) => proj.toXY(q)), widthM: p.widthM })),
      open: (props.features?.open ?? []).map((poly) => poly.map((q) => proj.toXY(q))),
    }),
    [props.features, proj],
  );
  const shadows = props.plants.length < 1200;
  const sunHigh = season === "summer" ? 0.95 : season === "winter" ? 0.45 : 0.7;

  return (
    <Canvas
      shadows={shadows}
      dpr={[1, 2]}
      camera={{ position: [size * 0.15, size * 0.55, size * 0.95], fov: 42, near: 0.5, far: size * 20 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
    >
      <color attach="background" args={[SKY[season]]} />
      <fog attach="fog" args={[SKY[season], size * 2.5, size * 6]} />
      <hemisphereLight args={["#fff8ea", "#8a7a5a", 0.95]} />
      {/* Sun from the south (positive z), high in summer and low in winter. */}
      <directionalLight
        castShadow={shadows}
        position={[-size * 0.3, size * sunHigh, size * 0.7]}
        intensity={season === "winter" ? 1.3 : 1.9}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-size}
        shadow-camera-right={size}
        shadow-camera-top={size}
        shadow-camera-bottom={-size}
        shadow-camera-far={size * 4}
      />
      <Ground ring={ring} season={season} size={size} features={features} />
      <Beds {...props} ring={ring} proj={proj} features={features} season={season} />
      <Plants {...props} proj={proj} shadows={shadows} />
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.15} minDistance={5} maxDistance={size * 4} />
    </Canvas>
  );
}

type Features = { paths: { line: XY[]; widthM: number }[]; open: XY[][] };

function Ground({ ring, season, size, features }: { ring: XY[]; season: Season; size: number; features: Features }) {
  const shape = useMemo(() => shapeFrom(ring), [ring]);
  const openShapes = useMemo(() => features.open.map(shapeFrom), [features]);
  const paths = useMemo(() => {
    const out: { x: number; z: number; len: number; w: number; angle: number }[] = [];
    for (const p of features.paths)
      for (let i = 0; i < p.line.length - 1; i++) {
        const [a, b] = [p.line[i], p.line[i + 1]];
        out.push({
          x: (a[0] + b[0]) / 2,
          z: -(a[1] + b[1]) / 2,
          len: Math.hypot(b[0] - a[0], b[1] - a[1]),
          w: p.widthM,
          angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
        });
      }
    return out;
  }, [features]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05} receiveShadow>
        <circleGeometry args={[size * 3, 64]} />
        <meshStandardMaterial color="#cfc3a6" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <extrudeGeometry args={[shape, { depth: 0.25, bevelEnabled: false }]} />
        <meshStandardMaterial color={GROUND[season]} />
      </mesh>
      {openShapes.map((s, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position-y={0.26} receiveShadow>
          <shapeGeometry args={[s]} />
          <meshStandardMaterial color="#efe6cf" transparent opacity={0.75} />
        </mesh>
      ))}
      {/* Paths, clipped to the site by drawing only inside the boundary's bounding area. */}
      {paths.map((p, i) => (
        <mesh key={i} position={[p.x, 0.27, p.z]} rotation={[-Math.PI / 2, 0, p.angle]} receiveShadow>
          <planeGeometry args={[p.len, p.w]} />
          <meshStandardMaterial color="#d6c4a0" />
        </mesh>
      ))}
    </group>
  );
}

function shapeFrom(ring: XY[]) {
  const s = new THREE.Shape();
  ring.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return s;
}

const tmp = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const color = new THREE.Color();

/** Crop beds in rows and groundcover patches in the open parts of the plot. */
function Beds({
  ring,
  plants,
  proj,
  season,
  groundcover,
  bedsM2,
  month,
  climate,
  features,
}: Props & { ring: XY[]; proj: ReturnType<typeof makeProjection>; season: Season; features: Features }) {
  const cells = useMemo(() => {
    const xs = ring.map((p) => p[0]);
    const ys = ring.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const trees = plants.filter((p) => p.species.form !== "groundcover").map((p) => ({ xy: proj.toXY(p.position), r: p.species.canopyDiameterM / 2 }));
    const step = 0.8;
    const free: XY[] = [];
    for (let y = minY + step / 2; y < maxY; y += step)
      for (let x = minX + step / 2; x < maxX; x += step) {
        const p: XY = [x, y];
        if (!pointInRing(p, ring) || distToLine(p, ring) < 0.8) continue;
        if (features.open.some((o) => pointInRing(p, o))) continue;
        if (features.paths.some((l) => distToLine(p, l.line) < l.widthM / 2 + 0.4)) continue;
        if (trees.some((t) => Math.hypot(t.xy[0] - x, t.xy[1] - y) < Math.max(1, t.r * 0.8))) continue;
        free.push(p);
      }
    const out: { xy: XY; species: Species }[] = [];
    const cropList = groundcover.filter((g) => g.species.form === "crop" && g.count > 0);
    // Crops fill whole rows from the south; each species gets a contiguous block.
    let i = 0;
    for (const g of cropList) {
      const n = Math.min(Math.round((bedsM2[g.species.id] ?? g.count * g.species.spacingM ** 2) / (step * step)), 1500);
      for (let k = 0; k < n && i < free.length; k++, i++) out.push({ xy: free[i], species: g.species });
    }
    const rest = free.slice(i);
    const covers = groundcover.filter((g) => g.species.form === "groundcover" && g.count > 0);
    if (covers.length && rest.length) {
      const rand = seededRandom(7);
      const want = Math.min(400, covers.reduce((t, g) => t + g.count, 0), rest.length);
      for (let k = 0; k < want; k++) {
        const p = rest[Math.floor(rand() * rest.length)];
        out.push({ xy: [p[0] + (rand() - 0.5) * 0.6, p[1] + (rand() - 0.5) * 0.6], species: covers[k % covers.length].species });
      }
    }
    return out;
  }, [ring, plants, proj, groundcover, bedsM2, features]);

  const ref = useRef<THREE.InstancedMesh>(null);
  const fruitRef = useRef<THREE.InstancedMesh>(null);
  const growing = useMemo(() => new Map(groundcover.map((g) => [g.species.id, growingMonths(g.species, climate)])), [groundcover, climate]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let f = 0;
    cells.forEach(({ xy: [x, y], species: s }, i) => {
      const r = seededRandom(i * 97 + 13);
      let h = 0.25;
      let w = 0.45;
      let c = GROUNDCOVER[season];
      if (s.form === "crop") {
        const months = growing.get(s.id) ?? [];
        const k = months.indexOf(month);
        const ph = s.phenology;
        if (k < 0) {
          // Fallow: bare soil ridge (saffron keeps a few leaves in winter and spring).
          h = 0.05;
          w = 0.5;
          c = SOIL;
          if (s.id === "crocus-sativus" && [12, 1, 2, 3, 4].includes(month)) {
            h = 0.15;
            c = "#6f8f4a";
          }
        } else {
          const stage = (k + 1) / months.length;
          h = Math.max(0.12, s.matureHeightM * Math.min(1, stage * 1.4));
          w = Math.min(0.75, Math.max(0.3, s.canopyDiameterM * 0.7));
          const cereal = s.family === "Poaceae" && s.id !== "oryza-sativa";
          c = cereal && stage > 0.8 ? "#d8b65a" : cereal && stage > 0.65 ? "#b8b85a" : "#5f9a45";
          if (ph.blossom.includes(month) && ph.blossomColor && s.id === "crocus-sativus") c = ph.blossomColor;
        }
        const fruiting = k >= 0 && s.phenology.fruit.includes(month) && s.phenology.fruitColor;
        if (fruiting && fruitRef.current) {
          color.set(s.phenology.fruitColor!);
          tmp.compose(new THREE.Vector3(x + 0.12, 0.25 + h * 0.6, -y + 0.1), q0, new THREE.Vector3(0.11, 0.11, 0.11).multiplyScalar(s.canopyDiameterM > 1 ? 2.5 : 1));
          fruitRef.current.setMatrixAt(f, tmp);
          fruitRef.current.setColorAt(f, color);
          f++;
        }
      } else {
        const sc = 0.5 + r() * 0.5;
        h = 0.25 * sc;
        w = 0.6 * sc;
        if (s.phenology.blossom.includes(month) && s.phenology.blossomColor) c = r() > 0.4 ? s.phenology.blossomColor : c;
      }
      color.set(c).offsetHSL(0, 0, (r() - 0.5) * 0.06);
      tmp.compose(new THREE.Vector3(x, 0.25 + h / 2, -y), q0, new THREE.Vector3(w, h, w));
      mesh.setMatrixAt(i, tmp);
      mesh.setColorAt(i, color);
    });
    mesh.count = cells.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (fruitRef.current) {
      fruitRef.current.count = f;
      fruitRef.current.instanceMatrix.needsUpdate = true;
      if (fruitRef.current.instanceColor) fruitRef.current.instanceColor.needsUpdate = true;
      fruitRef.current.computeBoundingSphere();
    }
  }, [cells, month, season, growing]);

  if (!cells.length) return null;
  return (
    <group>
      <instancedMesh key={`beds-${cells.length}`} ref={ref} args={[undefined, undefined, cells.length]} receiveShadow castShadow={false}>
        <icosahedronGeometry args={[0.6, 0]} />
        <meshStandardMaterial flatShading />
      </instancedMesh>
      <instancedMesh key={`bedfruit-${cells.length}`} ref={fruitRef} args={[undefined, undefined, cells.length]}>
        <sphereGeometry args={[1, 6, 5]} />
        <meshStandardMaterial roughness={0.5} />
      </instancedMesh>
    </group>
  );
}

interface Placed {
  plant: PlantInstance;
  x: number;
  z: number;
  height: number;
  canopy: number;
  age: number;
}

function Plants({
  plants,
  proj,
  year,
  month,
  climate,
  shadows,
  labels,
  lang,
}: Props & { proj: ReturnType<typeof makeProjection>; shadows: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const placed = useMemo<Placed[]>(
    () =>
      plants
        .filter((p) => p.species.form !== "groundcover" && p.species.form !== "crop")
        .map((p) => {
          const [x, y] = proj.toXY(p.position);
          const { heightM, canopyM } = sizeAt(p.species, p.startAge + year);
          return { plant: p, x, z: -y, height: heightM, canopy: canopyM, age: p.startAge + year };
        }),
    [plants, proj, year],
  );
  const groups = useMemo(() => {
    const m = new Map<string, Placed[]>();
    for (const p of placed) m.set(p.plant.species.id, [...(m.get(p.plant.species.id) ?? []), p]);
    return [...m.values()];
  }, [placed]);
  const sel = placed.find((p) => p.plant.id === selected);
  const selLook = sel ? lookOf(sel.plant.species, month, climate, sel.age) : null;
  const n = (x: number, d = 1) => new Intl.NumberFormat(lang === "fa" ? "fa-IR" : "en-US", { maximumFractionDigits: d }).format(x);

  return (
    <group>
      {groups.map((g) => (
        <SpeciesGroup
          key={g[0].plant.species.id}
          items={g}
          month={month}
          climate={climate}
          shadows={shadows}
          onSelect={(id) => setSelected(id === selected ? null : id)}
        />
      ))}
      <ExistingRings items={placed.filter((p) => p.plant.existing)} />
      {sel && selLook && (
        <Html position={[sel.x, sel.height + 1, sel.z]} center zIndexRange={[20, 0]}>
          <div
            dir={lang === "fa" ? "rtl" : "ltr"}
            className="pointer-events-none w-52 rounded-xl bg-paper/95 p-3 text-xs text-ink shadow-lg ring-1 ring-forest/15"
          >
            <div className="font-semibold text-forest">{sel.plant.species.names[lang]}</div>
            <div className="italic text-ink/60" dir="ltr">
              {sel.plant.species.scientificName}
            </div>
            <div className="mt-1.5 flex flex-col gap-0.5">
              <span className={sel.plant.existing ? "text-clay" : "text-sage"}>{sel.plant.existing ? labels.existing : labels.planned}</span>
              <span>
                {labels.age}: {n((sel.plant.reportedAge ?? sel.plant.startAge) + year, 0)} {labels.yrs}
              </span>
              <span>
                {labels.height}: {n(sel.height)} m
              </span>
              <span>
                {labels.canopy}: {n(sel.canopy)} m
              </span>
              {(selLook.blossom || selLook.fruit || selLook.state === "bare") && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {selLook.blossom && <Chip color={selLook.blossom} text={labels.blossom} />}
                  {selLook.fruit && <Chip color={selLook.fruit} text={labels.fruit} />}
                  {selLook.state === "bare" && <Chip color="#7d6a55" text={labels.bare} />}
                </span>
              )}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function Chip({ color, text }: { color: string; text: string }) {
  return (
    <span className="flex items-center gap-1 rounded-full bg-sand px-1.5 py-0.5">
      <span className="h-2 w-2 rounded-full ring-1 ring-ink/10" style={{ backgroundColor: color }} />
      {text}
    </span>
  );
}

const BRANCHES = 5;

function SpeciesGroup({
  items,
  month,
  climate,
  shadows,
  onSelect,
}: {
  items: Placed[];
  month: number;
  climate: MonthlyClimate[];
  shadows: boolean;
  onSelect: (id: string) => void;
}) {
  const s = items[0].plant.species;
  const shape = shapeOf(s);
  const template = TEMPLATES[shape] ?? TEMPLATES.round!;
  const conifer = shape === "columnar" || shape === "conical";
  const palm = shape === "palm";
  const blobsPer = conifer ? 3 : palm ? 10 : template.length;
  const dotsPer = (p: Placed) => Math.round(Math.min(60, Math.max(8, p.canopy * 5)));
  const maxDots = items.reduce((t, p) => t + dotsPer(p), 0);

  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const blossomRef = useRef<THREE.InstancedMesh>(null);
  const fruitRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    let crownN = 0;
    let blossomN = 0;
    let fruitN = 0;
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const qq = new THREE.Quaternion();
    const e = new THREE.Euler();
    items.forEach((p, i) => {
      const rand = seededRandom(hash(p.plant.id));
      const look = lookOf(s, month, climate, p.age);
      const trunkH = Math.max(0.15, p.height * (TRUNK[shape] ?? 0.3));
      const crownH = Math.max(0.3, p.height - trunkH);
      const r = Math.max(0.2, p.canopy / 2);
      const trunkW = Math.max(0.06, p.canopy * (palm ? 0.045 : shape === "shrub" ? 0.03 : 0.06));
      const rot = rand() * Math.PI * 2;
      const lean = (rand() - 0.5) * (palm ? 0.12 : 0.04);

      // Trunk.
      e.set(lean, rot, lean * 0.5);
      qq.setFromEuler(e);
      tmp.compose(v.set(p.x, 0.25 + trunkH / 2, p.z), qq, sc.set(trunkW, trunkH, trunkW));
      trunkRef.current?.setMatrixAt(i, tmp);

      // Main branches rising from the top of the trunk (seen when the crown is bare or thin).
      for (let b = 0; b < BRANCHES; b++) {
        const a = rot + (b / BRANCHES) * Math.PI * 2;
        const tilt = shape === "weeping" ? 0.9 : shape === "vase" ? 0.45 : shape === "umbrella" ? 1.05 : shape === "spreading" ? 0.8 : 0.55;
        const len = conifer || palm ? 0.001 : Math.min(crownH * 0.85, r * 1.1) / Math.cos(tilt * 0.6);
        e.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt, "XYZ");
        qq.setFromEuler(e);
        const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(qq);
        tmp.compose(
          v.set(p.x + (dir.x * len) / 2, 0.25 + trunkH + (dir.y * len) / 2 - 0.05, p.z + (dir.z * len) / 2),
          qq,
          sc.set(trunkW * 0.55, len, trunkW * 0.55),
        );
        branchRef.current?.setMatrixAt(i * BRANCHES + b, tmp);
      }

      // Crown.
      const crownBlobs: { c: THREE.Vector3; rad: THREE.Vector3 }[] = [];
      if (look.foliage) {
        const dens = look.density;
        if (conifer) {
          for (let k = 0; k < 3; k++) {
            const hk = crownH * (shape === "columnar" ? 0.55 : 0.6);
            const yk = 0.25 + trunkH + crownH * (k * 0.22) + hk / 2;
            const rk = r * (shape === "columnar" ? 1 - k * 0.12 : 1 - k * 0.28);
            tmp.compose(v.set(p.x, yk, p.z), q0, sc.set(rk, hk, rk));
            crownRef.current?.setMatrixAt(crownN, tmp);
            color.set(look.foliage).offsetHSL(0, 0, (rand() - 0.5) * 0.05 - k * 0.015);
            crownRef.current?.setColorAt(crownN, color);
            crownN++;
            crownBlobs.push({ c: new THREE.Vector3(p.x, yk, p.z), rad: new THREE.Vector3(rk * 0.8, hk * 0.45, rk * 0.8) });
          }
        } else if (palm) {
          for (let k = 0; k < blobsPer; k++) {
            const a = rot + (k / blobsPer) * Math.PI * 2;
            const droop = 0.9 + rand() * 0.5;
            e.set(Math.sin(a) * droop, 0, -Math.cos(a) * droop, "XYZ");
            qq.setFromEuler(e);
            const len = r * 1.05;
            const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(qq);
            tmp.compose(
              v.set(p.x + (dir.x * len) / 2, 0.25 + trunkH + (dir.y * len) / 2, p.z + (dir.z * len) / 2),
              qq,
              sc.set(r * 0.16, len, r * 0.04),
            );
            crownRef.current?.setMatrixAt(crownN, tmp);
            color.set(look.foliage).offsetHSL(0, 0, (rand() - 0.5) * 0.08);
            crownRef.current?.setColorAt(crownN, color);
            crownN++;
          }
          crownBlobs.push({ c: new THREE.Vector3(p.x, 0.25 + trunkH - 0.3, p.z), rad: new THREE.Vector3(r * 0.25, 0.4, r * 0.25) });
        } else {
          const squash = SQUASH[shape] ?? 1;
          const cos = Math.cos(rot);
          const sin = Math.sin(rot);
          for (const [bx, by, bz, bs] of template) {
            const rx = bx * cos - bz * sin;
            const rz = bx * sin + bz * cos;
            const jitter = 0.9 + rand() * 0.2;
            const rad = r * bs * jitter * (0.75 + 0.25 * dens);
            const ry = Math.min(rad * squash, crownH * 0.6);
            const c = new THREE.Vector3(p.x + rx * r * 0.85, 0.25 + trunkH + by * crownH, p.z + rz * r * 0.85);
            tmp.compose(c, q0, sc.set(rad, ry, rad));
            crownRef.current?.setMatrixAt(crownN, tmp);
            // Autumn crowns mix their colour with a little lingering green.
            const col = look.autumn && rand() < 0.25 ? shade("#9a9a3a", 0) : look.foliage;
            color.set(col).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.07 + (by - 0.5) * 0.06);
            crownRef.current?.setColorAt(crownN, color);
            crownN++;
            crownBlobs.push({ c, rad: new THREE.Vector3(rad, ry, rad) });
          }
        }
      }
      // With no leaves, flowers and fruit sit in the space of the branches.
      if (!crownBlobs.length)
        crownBlobs.push({
          c: new THREE.Vector3(p.x, 0.25 + trunkH + crownH * 0.5, p.z),
          rad: new THREE.Vector3(r * 0.85, crownH * 0.45, r * 0.85),
        });

      const surface = (top: boolean) => {
        const b = crownBlobs[Math.floor(rand() * crownBlobs.length)];
        const th = rand() * Math.PI * 2;
        const ph = top ? Math.acos(1 - rand() * 1.2) : Math.acos(rand() * 1.6 - 0.9);
        const k = look.foliage ? 0.97 : 0.4 + rand() * 0.6;
        return new THREE.Vector3(
          b.c.x + Math.sin(ph) * Math.cos(th) * b.rad.x * k,
          b.c.y + Math.cos(ph) * b.rad.y * k,
          b.c.z + Math.sin(ph) * Math.sin(th) * b.rad.z * k,
        );
      };
      const dots = dotsPer(p);
      if (look.blossom && blossomRef.current) {
        const nB = look.foliage ? Math.round(dots * 1.6) : dots * 2;
        for (let k = 0; k < nB && blossomN < maxDots * 2; k++) {
          const at = surface(true);
          const sz = Math.max(0.07, r * 0.07) * (0.7 + rand() * 0.6);
          tmp.compose(at, q0, sc.set(sz, sz, sz));
          blossomRef.current.setMatrixAt(blossomN, tmp);
          color.set(look.blossom).offsetHSL(0, 0, (rand() - 0.5) * 0.06);
          blossomRef.current.setColorAt(blossomN, color);
          blossomN++;
        }
      }
      if (look.fruit && fruitRef.current) {
        const big = ["citrullus-lanatus", "cucumis-melo", "cydonia-oblonga", "punica-granatum", "citrus-sinensis", "citrus-aurantium", "malus-domestica", "diospyros-kaki"].includes(s.id);
        const sz0 = palm ? 0.12 : big ? 0.11 : 0.07;
        const nF = palm ? 18 : Math.round(dots * 0.6);
        for (let k = 0; k < nF && fruitN < maxDots; k++) {
          const at = palm
            ? new THREE.Vector3(p.x + (rand() - 0.5) * 0.7, 0.25 + trunkH - 0.2 - rand() * 0.6, p.z + (rand() - 0.5) * 0.7)
            : surface(false);
          const sz = Math.max(sz0, r * sz0 * 0.5) * (0.85 + rand() * 0.3);
          tmp.compose(at, q0, sc.set(sz, sz, sz));
          fruitRef.current.setMatrixAt(fruitN, tmp);
          color.set(look.fruit).offsetHSL(0, 0, (rand() - 0.5) * 0.08);
          fruitRef.current.setColorAt(fruitN, color);
          fruitN++;
        }
      }
    });
    const finish = (m: THREE.InstancedMesh | null, count: number) => {
      if (!m) return;
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    };
    finish(trunkRef.current, items.length);
    finish(branchRef.current, items.length * BRANCHES);
    finish(crownRef.current, crownN);
    finish(blossomRef.current, blossomN);
    finish(fruitRef.current, fruitN);
  }, [items, month, climate, s, shape, template, conifer, palm, blobsPer, maxDots]);

  const click = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId == null) return;
    const obj = e.object as THREE.InstancedMesh;
    const per = obj === branchRef.current ? BRANCHES : obj === trunkRef.current ? 1 : blobsPer;
    const idx = Math.min(items.length - 1, Math.floor(e.instanceId / per));
    onSelect(items[idx].plant.id);
  };
  const hover = {
    onPointerOver: () => (document.body.style.cursor = "pointer"),
    onPointerOut: () => (document.body.style.cursor = ""),
  };
  const key = `${items.length}-${maxDots}`;

  return (
    <group>
      <instancedMesh key={`t${key}`} ref={trunkRef} args={[undefined, undefined, items.length]} castShadow={shadows} onPointerDown={click} {...hover}>
        <cylinderGeometry args={[0.55, 1, 1, 7]} />
        <meshStandardMaterial color={palm ? "#9a7b52" : s.id === "platanus-orientalis" ? "#a8a088" : "#6a4f35"} flatShading />
      </instancedMesh>
      <instancedMesh key={`b${key}`} ref={branchRef} args={[undefined, undefined, items.length * BRANCHES]} castShadow={shadows} onPointerDown={click} {...hover}>
        <cylinderGeometry args={[0.45, 1, 1, 5]} />
        <meshStandardMaterial color="#6e5640" flatShading />
      </instancedMesh>
      <instancedMesh
        key={`c${key}`}
        ref={crownRef}
        args={[undefined, undefined, items.length * blobsPer]}
        castShadow={shadows}
        onPointerDown={click}
        {...hover}
      >
        {conifer ? <coneGeometry args={[1, 1, 8]} /> : palm ? <boxGeometry args={[1, 1, 1]} /> : <icosahedronGeometry args={[1, 1]} />}
        <meshStandardMaterial flatShading roughness={0.85} />
      </instancedMesh>
      <instancedMesh key={`f${key}`} ref={blossomRef} args={[undefined, undefined, maxDots * 2]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <instancedMesh key={`r${key}`} ref={fruitRef} args={[undefined, undefined, maxDots]} castShadow={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial roughness={0.45} />
      </instancedMesh>
    </group>
  );
}

function ExistingRings({ items }: { items: Placed[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    items.forEach((p, i) => {
      const r = Math.max(0.8, p.canopy / 2);
      tmp.compose(
        new THREE.Vector3(p.x, 0.3, p.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
        new THREE.Vector3(r, r, 1),
      );
      ref.current?.setMatrixAt(i, tmp);
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    }
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>
      <ringGeometry args={[0.9, 1, 32]} />
      <meshBasicMaterial color="#c1653f" side={THREE.DoubleSide} />
    </instancedMesh>
  );
}
