"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { makeProjection } from "@/lib/blueprint";
import { sizeAt, type PlantInstance } from "@/lib/forecast";
import type { Species } from "@/lib/types";

export type Season = "spring" | "summer" | "autumn" | "winter";

type Shape = "round" | "cone" | "palm" | "umbrella" | "bush";
const CONE = new Set(["cupressus-sempervirens", "juniperus-polycarpos", "taxus-baccata"]);
const UMBRELLA = new Set(["vachellia-tortilis", "albizia-julibrissin", "prosopis-cineraria", "pistacia-atlantica"]);
const BLOSSOM: Record<string, string> = {
  "prunus-dulcis": "#f6efe9",
  "prunus-divaricata": "#f6f1ea",
  "cerasus-mahaleb": "#f7f3ea",
  "pyrus-glabra": "#f4f1e8",
  "crataegus-azarolus": "#f3efe6",
  "mespilus-germanica": "#f4efe5",
  "cercis-griffithii": "#c2508a",
  "amygdalus-scoparia": "#f2dce4",
  "amygdalus-lycioides": "#f2dce4",
  "elaeagnus-angustifolia": "#cfd6b0",
};
const AUTUMN: Record<string, string> = {
  "parrotia-persica": "#b8432f",
  "acer-monspessulanum": "#d08a2e",
  "acer-velutinum": "#d4a03a",
  "rhus-coriaria": "#b83a2a",
  "pistacia-atlantica": "#b5562f",
  "pistacia-khinjuk": "#b5562f",
  "pistacia-vera": "#c0703a",
  "zelkova-carpinifolia": "#c47a35",
  "cercis-griffithii": "#d9b04a",
  "punica-granatum": "#e0b23a",
  "quercus-brantii": "#a8743a",
};

/** Deterministic Park-Miller generator, so groundcover does not jump between renders. */
function seededRandom(start: number) {
  let seed = start;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function shapeOf(s: Species): Shape {
  if (s.form !== "tree") return "bush";
  if (s.id === "phoenix-dactylifera") return "palm";
  if (CONE.has(s.id)) return "cone";
  if (UMBRELLA.has(s.id)) return "umbrella";
  return "round";
}

/** Crown colour, or null when the plant is bare. */
function crownColor(s: Species, season: Season): string | null {
  if (s.leafHabit === "evergreen") {
    const base = s.form === "tree" ? "#2f5d3a" : "#4d7a4a";
    return season === "winter" ? "#3f5e46" : base;
  }
  if (season === "winter") return null;
  if (season === "spring") return BLOSSOM[s.id] ?? "#86b85a";
  if (season === "autumn") return AUTUMN[s.id] ?? "#c9952f";
  return s.form === "tree" ? "#3f7a3f" : "#5c8c4a";
}

const SKY: Record<Season, string> = { spring: "#eaf0e4", summer: "#f4ecda", autumn: "#efe3d0", winter: "#e7eaec" };
const GROUND: Record<Season, string> = { spring: "#d9cf9b", summer: "#e3d2a6", autumn: "#dcc59a", winter: "#d6cdbd" };
const GROUNDCOVER: Record<Season, string> = { spring: "#7fae5a", summer: "#8aa65a", autumn: "#a59a55", winter: "#9a9378" };

interface Props {
  plants: PlantInstance[];
  groundcover: { species: Species; count: number }[];
  boundary: [number, number][];
  centroid: [number, number];
  year: number;
  season: Season;
  labels: { planned: string; existing: string; age: string; height: string; canopy: string; yrs: string };
  lang: "fa" | "en";
}

export default function Scene3D(props: Props) {
  const proj = useMemo(() => makeProjection(props.centroid), [props.centroid]);
  const ring = useMemo(() => props.boundary.map((p) => proj.toXY(p)), [props.boundary, proj]);
  const size = useMemo(() => {
    const xs = ring.map((p) => p[0]);
    const ys = ring.map((p) => p[1]);
    return Math.max(20, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }, [ring]);
  const shadows = props.plants.length < 1500;

  return (
    <Canvas
      shadows={shadows}
      dpr={[1, 2]}
      camera={{ position: [size * 0.15, size * 0.55, size * 0.95], fov: 42, near: 0.5, far: size * 20 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
    >
      <color attach="background" args={[SKY[props.season]]} />
      <fog attach="fog" args={[SKY[props.season], size * 2.5, size * 6]} />
      <hemisphereLight args={["#fff8ea", "#8a7a5a", 0.9]} />
      {/* Sun from the south (positive z), high in summer and low in winter. */}
      <directionalLight
        castShadow={shadows}
        position={[-size * 0.3, props.season === "winter" ? size * 0.45 : size * 0.9, size * 0.7]}
        intensity={props.season === "winter" ? 1.3 : 1.9}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-size}
        shadow-camera-right={size}
        shadow-camera-top={size}
        shadow-camera-bottom={-size}
        shadow-camera-far={size * 4}
      />
      <Ground ring={ring} season={props.season} size={size} />
      <Groundcover ring={ring} plants={props.plants} proj={proj} season={props.season} total={props.groundcover.reduce((s, g) => s + g.count, 0)} />
      <Plants {...props} proj={proj} shadows={shadows} />
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.15} minDistance={5} maxDistance={size * 4} />
    </Canvas>
  );
}

function Ground({ ring, season, size }: { ring: [number, number][]; season: Season; size: number }) {
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    ring.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    return s;
  }, [ring]);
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
    </group>
  );
}

/** Low patches of groundcover scattered in the open parts of the plot. */
function Groundcover({
  ring,
  plants,
  proj,
  season,
  total,
}: {
  ring: [number, number][];
  plants: PlantInstance[];
  proj: ReturnType<typeof makeProjection>;
  season: Season;
  total: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const points = useMemo(() => {
    if (!total) return [];
    const xs = ring.map((p) => p[0]);
    const ys = ring.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const trees = plants.map((p) => proj.toXY(p.position));
    const out: [number, number][] = [];
    const rand = seededRandom(7);
    const target = Math.min(total, 400);
    for (let tries = 0; out.length < target && tries < target * 20; tries++) {
      const p: [number, number] = [minX + rand() * (maxX - minX), minY + rand() * (maxY - minY)];
      if (!inRing(p, ring)) continue;
      if (trees.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 2)) continue;
      out.push(p);
    }
    return out;
  }, [ring, plants, proj, total]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    points.forEach(([x, y], i) => {
      const s = 0.5 + ((i * 37) % 10) / 12;
      m.compose(new THREE.Vector3(x, 0.3, -y), new THREE.Quaternion(), new THREE.Vector3(s, 0.25, s));
      mesh.setMatrixAt(i, m);
    });
    mesh.count = points.length;
    mesh.instanceMatrix.needsUpdate = true;
  }, [points]);

  if (!points.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, points.length]} receiveShadow>
      <icosahedronGeometry args={[0.6, 0]} />
      <meshStandardMaterial color={GROUNDCOVER[season]} flatShading />
    </instancedMesh>
  );
}

function inRing([x, y]: [number, number], ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

interface Placed {
  plant: PlantInstance;
  x: number;
  z: number;
  height: number;
  canopy: number;
}

function Plants({
  plants,
  proj,
  year,
  season,
  shadows,
  labels,
  lang,
}: Props & { proj: ReturnType<typeof makeProjection>; shadows: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const placed = useMemo<Placed[]>(
    () =>
      plants
        .filter((p) => p.species.form !== "groundcover")
        .map((p) => {
          const [x, y] = proj.toXY(p.position);
          const { heightM, canopyM } = sizeAt(p.species, p.startAge + year);
          return { plant: p, x, z: -y, height: heightM, canopy: canopyM };
        }),
    [plants, proj, year],
  );
  const groups = useMemo(() => {
    const m = new Map<string, Placed[]>();
    for (const p of placed) m.set(p.plant.species.id, [...(m.get(p.plant.species.id) ?? []), p]);
    return [...m.values()];
  }, [placed]);
  const sel = placed.find((p) => p.plant.id === selected);
  const n = (x: number, d = 1) => new Intl.NumberFormat(lang === "fa" ? "fa-IR" : "en-US", { maximumFractionDigits: d }).format(x);

  return (
    <group>
      {groups.map((g) => (
        <SpeciesGroup
          key={g[0].plant.species.id}
          items={g}
          season={season}
          shadows={shadows}
          onSelect={(id) => setSelected(id === selected ? null : id)}
        />
      ))}
      <ExistingRings items={placed.filter((p) => p.plant.existing)} />
      {sel && (
        <Html position={[sel.x, sel.height + 1, sel.z]} center distanceFactor={undefined} zIndexRange={[20, 0]}>
          <div
            dir={lang === "fa" ? "rtl" : "ltr"}
            className="pointer-events-none w-52 rounded-xl bg-paper/95 p-3 text-xs text-ink shadow-lg ring-1 ring-forest/15"
          >
            <div className="font-semibold text-forest">{sel.plant.species.names[lang]}</div>
            <div className="italic text-ink/60" dir="ltr">
              {sel.plant.species.scientificName}
            </div>
            <div className="mt-1.5 flex flex-col gap-0.5">
              <span className={sel.plant.existing ? "text-clay" : "text-sage"}>
                {sel.plant.existing ? labels.existing : labels.planned}
              </span>
              <span>
                {labels.age}: {n((sel.plant.reportedAge ?? sel.plant.startAge) + year, 0)} {labels.yrs}
              </span>
              <span>
                {labels.height}: {n(sel.height)} m
              </span>
              <span>
                {labels.canopy}: {n(sel.canopy)} m
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

const tmp = new THREE.Matrix4();
const q = new THREE.Quaternion();

function SpeciesGroup({
  items,
  season,
  shadows,
  onSelect,
}: {
  items: Placed[];
  season: Season;
  shadows: boolean;
  onSelect: (id: string) => void;
}) {
  const s = items[0].plant.species;
  const shape = shapeOf(s);
  const color = crownColor(s, season);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    items.forEach((p, i) => {
      const trunkH = shape === "bush" ? 0.15 : shape === "palm" ? p.height * 0.85 : shape === "cone" ? p.height * 0.15 : p.height * 0.35;
      const trunkW = Math.max(0.08, p.canopy * (shape === "palm" ? 0.05 : 0.07));
      tmp.compose(new THREE.Vector3(p.x, 0.25 + trunkH / 2, p.z), q, new THREE.Vector3(trunkW, trunkH, trunkW));
      trunkRef.current?.setMatrixAt(i, tmp);

      const r = p.canopy / 2;
      let pos: THREE.Vector3;
      let scale: THREE.Vector3;
      if (shape === "cone") {
        const h = p.height * 0.9;
        pos = new THREE.Vector3(p.x, 0.25 + p.height * 0.1 + h / 2, p.z);
        scale = new THREE.Vector3(r, h, r);
      } else if (shape === "palm") {
        pos = new THREE.Vector3(p.x, 0.25 + trunkH + 0.4, p.z);
        scale = new THREE.Vector3(r, Math.max(0.6, p.height * 0.12), r);
      } else if (shape === "umbrella") {
        const h = Math.max(0.6, p.height * 0.35);
        pos = new THREE.Vector3(p.x, 0.25 + trunkH + h / 2, p.z);
        scale = new THREE.Vector3(r, h / 2, r);
      } else if (shape === "bush") {
        const h = Math.max(0.3, p.height);
        pos = new THREE.Vector3(p.x, 0.25 + h / 2, p.z);
        scale = new THREE.Vector3(r, h / 2, r);
      } else {
        const h = p.height * 0.72;
        pos = new THREE.Vector3(p.x, 0.25 + trunkH + h / 2 - p.height * 0.05, p.z);
        scale = new THREE.Vector3(r, h / 2, r);
      }
      // Bare deciduous crowns shrink to a faint twig silhouette.
      if (!color) scale.multiplyScalar(0.85);
      tmp.compose(pos, q, scale);
      crownRef.current?.setMatrixAt(i, tmp);
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (crownRef.current) {
      crownRef.current.instanceMatrix.needsUpdate = true;
      crownRef.current.computeBoundingSphere();
    }
    trunkRef.current?.computeBoundingSphere();
  }, [items, shape, color]);

  const click = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId != null) onSelect(items[e.instanceId].plant.id);
  };

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, items.length]} castShadow={shadows} onPointerDown={click}>
        <cylinderGeometry args={[0.6, 1, 1, 6]} />
        <meshStandardMaterial color={shape === "palm" ? "#9a7b52" : "#6e5236"} flatShading />
      </instancedMesh>
      <instancedMesh
        key={`${shape}-${color ?? "bare"}`}
        ref={crownRef}
        args={[undefined, undefined, items.length]}
        castShadow={shadows && Boolean(color)}
        onPointerDown={click}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        {shape === "cone" ? (
          <coneGeometry args={[1, 1, 7]} />
        ) : shape === "palm" ? (
          <coneGeometry args={[1, 1, 9, 1, true]} />
        ) : (
          <icosahedronGeometry args={[1, 1]} />
        )}
        {color ? (
          <meshStandardMaterial color={color} flatShading side={shape === "palm" ? THREE.DoubleSide : THREE.FrontSide} />
        ) : (
          <meshStandardMaterial color="#7d6a55" wireframe transparent opacity={0.45} />
        )}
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
