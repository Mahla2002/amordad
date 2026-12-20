"use client";

import { area, centroid } from "@turf/turf";
import type { Feature, Polygon } from "geojson";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getMyLand } from "@/i18n/myland";
import { assessSite, FALLBACK_CLIMATE } from "@/lib/assessment";
import type { LayoutId } from "@/lib/blueprint";
import { nearestZone } from "@/lib/climate";
import { species, speciesById } from "@/lib/data";
import { ageForHeight, instancesFrom, sizeAt } from "@/lib/forecast";
import { buildPlan, rankLayouts, type PlanItem } from "@/lib/plan";
import { boundaryFromPoints, loadPlans, parseCoordinates, type SavedPlan } from "@/lib/plans";
import { choosePalette, rankSpecies } from "@/lib/recommend";
import type { ExistingPlant, Goal, SiteAnswers } from "@/lib/types";
import { getPlan } from "@/i18n/plan";
import { LandUseStep, WaterStep } from "./FormSteps";
import type { MapCircle, MapMode } from "./MapView";
import { Results, type Result } from "./Results";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-sand" />,
});

export const PALETTE_COLORS = ["#2f6b3a", "#6b8e3d", "#5f8c7e", "#b5763c", "#d9a25a", "#c1653f", "#3f7f8c", "#8a9a5b", "#a35d6a"];
const GOALS: Goal[] = ["greenery", "air", "agriculture", "water"];
const OPTIONS = {
  soilDepth: ["shallow", "medium", "deep"],
  salinity: ["no", "some", "high"],
  windExposure: ["sheltered", "moderate", "exposed"],
} as const;

const woody = [...species].filter((s) => (s.form === "tree" || s.form === "shrub") && s.plannerEligible);

export default function MyLand({ lang }: { lang: Lang }) {
  const t = getMyLand(lang);
  const tp = getPlan(lang);
  const n = useCallback((x: number, d = 0) => formatNumber(x, lang, d), [lang]);

  const [tab, setTab] = useState<"draw" | "coords">("draw");
  const [mode, setMode] = useState<MapMode>("idle");
  const [boundary, setBoundary] = useState<Feature<Polygon> | null>(null);
  const [coordText, setCoordText] = useState("");
  const [side, setSide] = useState(40);
  const [coordError, setCoordError] = useState(false);
  const [existing, setExisting] = useState<ExistingPlant[]>([]);
  const [answers, setAnswers] = useState<SiteAnswers>({
    soilDepth: "medium",
    salinity: "no",
    windExposure: "moderate",
    goals: ["greenery", "water"],
    water: { sources: [], rainOnly: false },
    landUse: "residential",
    priorities: ["shade", "irrigation"],
  });
  const [items, setItems] = useState<PlanItem[]>([]);
  const [layout, setLayout] = useState<LayoutId>("natural");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [flyTo, setFlyTo] = useState<[number, number] | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState("");
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // localStorage and the query string are only available after hydration.
    const id = requestAnimationFrame(() => {
      setPlans(loadPlans());
      const q = new URLSearchParams(window.location.search);
      const lat = Number(q.get("lat"));
      const lon = Number(q.get("lon"));
      if (q.get("lat") && Number.isFinite(lat) && Number.isFinite(lon)) {
        setTab("coords");
        setCoordText(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);
        setSide(Number(q.get("side")) || 60);
        setFlyTo([lon, lat]);
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const onBoundary = useCallback((b: Feature<Polygon>) => {
    setBoundary(b);
    setMode("idle");
    setResult(null);
  }, []);

  const onMapClick = useCallback(
    ([lon, lat]: [number, number]) => {
      const zone = nearestZone(lat, lon).zone;
      const s = woody.find((x) => x.zones.includes(zone) && x.form === "tree") ?? woody[0];
      setExisting((list) => [
        ...list,
        { id: `e${Date.now()}`, speciesId: s.id, position: [lon, lat], ageYears: 10, heightM: Math.round(sizeAt(s, 10).heightM * 10) / 10 },
      ]);
      setMode("idle");
      setResult(null);
    },
    [],
  );

  function applyCoords() {
    const pts = parseCoordinates(coordText);
    const b = pts && boundaryFromPoints(pts, side);
    setCoordError(!b);
    if (b) onBoundary(b);
  }

  async function analyse() {
    if (!boundary || !answers.goals.length) return;
    setBusy(true);
    try {
      const site = await assessSite(boundary, answers);
      const ranked = rankSpecies(species, site);
      const palette = choosePalette(ranked, answers.goals);
      setItems(palette.map((p) => ({ speciesId: p.species.id, count: null })));
      setLayout(rankLayouts(answers.landUse, answers.priorities)[0].id);
      setResult({ site, ranked, palette });
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } finally {
      setBusy(false);
    }
  }

  function openPlan(p: SavedPlan) {
    setPlanId(p.id);
    setPlanName(p.name);
    setBoundary(p.boundary);
    setAnswers(p.answers);
    setExisting(p.existing);
    if (p.result) {
      const site = { ...p.result.site, answers: { ...p.answers, ...p.result.site.answers } };
      const ranked = rankSpecies(species, site);
      const palette = p.result.paletteIds.map((id) => ranked.find((r) => r.species.id === id)!).filter(Boolean);
      setItems(p.result.items ?? palette.map((x) => ({ speciesId: x.species.id, count: null })));
      setLayout((p.result.layout as LayoutId) ?? p.result.blueprint.layout ?? "natural");
      setResult({ site, ranked, palette });
    } else setResult(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const obstacles = useMemo(
    () =>
      existing.map((e) => {
        const s = speciesById.get(e.speciesId)!;
        return { position: e.position, radiusM: sizeAt(s, ageForHeight(s, e.heightM)).canopyM / 2 };
      }),
    [existing],
  );
  const plan = useMemo(() => {
    if (!result) return null;
    const list = items.map((i) => speciesById.get(i.speciesId)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    return { ...buildPlan(result.site, list, items, layout, obstacles), species: list };
  }, [result, items, layout, obstacles]);

  const colorFor = useCallback(
    (id: string) => {
      const i = items.findIndex((p) => p.speciesId === id);
      return PALETTE_COLORS[(i >= 0 ? i : 0) % PALETTE_COLORS.length];
    },
    [items],
  );

  const circles = useMemo<MapCircle[]>(() => {
    const ex = existing.map((e) => {
      const s = speciesById.get(e.speciesId)!;
      return { id: e.id, position: e.position, radiusM: sizeAt(s, ageForHeight(s, e.heightM)).canopyM / 2, color: "#c1653f", existing: true };
    });
    const planned = (plan?.blueprint.placements ?? []).map((p) => ({
      id: p.id,
      position: p.position,
      radiusM: p.canopyRadiusM,
      color: colorFor(p.speciesId),
    }));
    return [...planned, ...ex];
  }, [existing, plan, colorFor]);

  const instances = useMemo(
    () => (plan ? instancesFrom(plan.blueprint.placements, existing, speciesById) : []),
    [plan, existing],
  );

  const areaM2 = boundary ? Math.round(area(boundary)) : 0;
  const previewClimate = useMemo(() => {
    if (result) return result.site.climate;
    if (!boundary) return FALLBACK_CLIMATE.central;
    const [lon, lat] = centroid(boundary).geometry.coordinates;
    return FALLBACK_CLIMATE[nearestZone(lat, lon).zone];
  }, [boundary, result]);
  const toggleGoal = (g: Goal) =>
    setAnswers((a) => ({ ...a, goals: a.goals.includes(g) ? a.goals.filter((x) => x !== g) : [...a.goals, g] }));

  return (
    <div>
      <section className="contour-bg bg-sand">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <h1 className="font-display text-4xl font-bold text-forest md:text-5xl">{t.title}</h1>
          <p className="mt-4 max-w-3xl text-lg leading-relaxed text-ink/80">{t.intro}</p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-5 py-10 lg:grid-cols-[420px_1fr]">
        <div className="no-print flex flex-col gap-7">
          <Step title={t.step1}>
            <div className="flex rounded-full bg-sand p-1 text-sm">
              {(["draw", "coords"] as const).map((x) => (
                <button
                  key={x}
                  onClick={() => setTab(x)}
                  className={`flex-1 rounded-full px-3 py-1.5 transition ${tab === x ? "bg-forest text-sand" : "text-forest"}`}
                >
                  {x === "draw" ? t.tabDraw : t.tabCoords}
                </button>
              ))}
            </div>
            {tab === "draw" ? (
              <>
                <p className="text-sm text-ink/70">{t.drawHelp}</p>
                <div className="flex flex-wrap gap-2">
                  <Button primary onClick={() => setMode("draw")} active={mode === "draw"}>
                    {boundary ? t.redraw : t.draw}
                  </Button>
                  <Button
                    onClick={() =>
                      navigator.geolocation?.getCurrentPosition((p) => setFlyTo([p.coords.longitude, p.coords.latitude]))
                    }
                  >
                    {t.myLocation}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-ink/70">{t.coordsHelp}</p>
                <textarea
                  dir="ltr"
                  rows={4}
                  value={coordText}
                  onChange={(e) => setCoordText(e.target.value)}
                  placeholder={"35.7219, 51.3347\n35.7223, 51.3356\n35.7216, 51.3361"}
                  className="rounded-xl border border-forest/15 bg-paper p-3 font-mono text-sm"
                />
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-ink/70">{t.coordsSide}</span>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={side}
                    onChange={(e) => setSide(Number(e.target.value) || 40)}
                    className="w-24 rounded-lg border border-forest/15 bg-paper px-2 py-1"
                  />
                </label>
                {coordError && <p className="text-sm text-clay">{t.coordsError}</p>}
                <Button primary onClick={applyCoords}>
                  {t.coordsApply}
                </Button>
              </>
            )}
            {boundary && (
              <p className="text-sm">
                {t.area}: <strong>{n(areaM2)} m²</strong>
                {areaM2 > 10000 && <span className="text-ink/60"> ({n(areaM2 / 10000, 2)} ha)</span>}
              </p>
            )}
          </Step>

          <Step title={t.step2}>
            <p className="text-sm text-ink/70">{t.existingHelp}</p>
            <Button
              onClick={() => setMode(mode === "addTree" ? "idle" : "addTree")}
              active={mode === "addTree"}
              disabled={!boundary}
            >
              {mode === "addTree" ? t.cancel : t.addTree}
            </Button>
            {mode === "addTree" && <p className="text-sm text-clay">{t.addingTree}</p>}
            {existing.length === 0 ? (
              <p className="text-xs text-ink/50">{t.noExisting}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {existing.map((e, i) => (
                  <li key={e.id} className="rounded-xl bg-paper p-3 text-sm ring-1 ring-clay/30">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-clay">#{n(i + 1)}</span>
                      <button
                        className="text-xs text-ink/50 hover:text-clay"
                        onClick={() => {
                          setExisting((l) => l.filter((x) => x.id !== e.id));
                          setResult(null);
                        }}
                      >
                        {t.remove}
                      </button>
                    </div>
                    <select
                      value={e.speciesId}
                      onChange={(ev) =>
                        setExisting((l) => l.map((x) => (x.id === e.id ? { ...x, speciesId: ev.target.value } : x)))
                      }
                      className="mt-2 w-full rounded-lg border border-forest/15 bg-paper px-2 py-1"
                      aria-label={t.species}
                    >
                      {[...woody]
                        .sort((a, b) => a.names[lang].localeCompare(b.names[lang], lang))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.names[lang]}
                          </option>
                        ))}
                    </select>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <NumberField
                        label={t.age}
                        value={e.ageYears}
                        onChange={(v) => setExisting((l) => l.map((x) => (x.id === e.id ? { ...x, ageYears: v } : x)))}
                      />
                      <NumberField
                        label={t.height}
                        value={e.heightM}
                        step={0.5}
                        onChange={(v) => setExisting((l) => l.map((x) => (x.id === e.id ? { ...x, heightM: v } : x)))}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Step>

          <Step title={t.step3}>
            {(Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]).map((field) => (
              <label key={field} className="flex flex-col gap-1 text-sm">
                <span className="text-ink/75">{t[field]}</span>
                <select
                  className="rounded-lg border border-forest/15 bg-paper px-2 py-1.5"
                  value={answers[field]}
                  onChange={(e) => setAnswers({ ...answers, [field]: e.target.value })}
                >
                  {OPTIONS[field].map((o) => (
                    <option key={o} value={o}>
                      {t[`${field}_${o}` as keyof typeof t] as string}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </Step>

          <Step title={tp.stepWater}>
            <WaterStep lang={lang} answers={answers} setAnswers={setAnswers} climate={previewClimate} />
          </Step>

          <Step title={tp.stepUse}>
            <LandUseStep lang={lang} answers={answers} setAnswers={setAnswers} />
          </Step>

          <Step title={tp.stepGoals}>
            <p className="text-sm text-ink/70">{t.goalsHelp}</p>
            <div className="grid grid-cols-2 gap-2">
              {GOALS.map((g) => {
                const on = answers.goals.includes(g);
                return (
                  <button
                    key={g}
                    onClick={() => toggleGoal(g)}
                    aria-pressed={on}
                    className={`rounded-xl px-3 py-2.5 text-start text-sm transition ${
                      on ? "bg-forest text-sand shadow-sm" : "bg-paper text-forest ring-1 ring-forest/15 hover:bg-forest/5"
                    }`}
                  >
                    {t[`goal_${g}`]}
                  </button>
                );
              })}
            </div>
          </Step>

          <div className="flex flex-col gap-2">
            <button
              onClick={analyse}
              disabled={busy || !boundary || !answers.goals.length}
              className="rounded-full bg-clay px-6 py-3.5 font-medium text-paper shadow-sm transition hover:brightness-95 disabled:opacity-50"
            >
              {busy ? t.analyzing : t.analyze}
            </button>
            {!boundary && <p className="text-center text-xs text-ink/50">{t.needBoundary}</p>}
            {boundary && !answers.goals.length && <p className="text-center text-xs text-clay">{t.needGoal}</p>}
          </div>
        </div>

        <div className="h-[60vh] overflow-hidden rounded-2xl shadow-sm ring-1 ring-forest/10 lg:sticky lg:top-20 lg:h-[calc(100vh-7rem)]">
          <MapView
            mode={mode}
            boundary={boundary}
            onBoundary={onBoundary}
            onMapClick={onMapClick}
            circles={circles}
            flyTo={flyTo}
            features={plan?.blueprint.features ?? null}
          />
        </div>
      </section>

      <div ref={resultsRef} className="scroll-mt-20">
        {result && boundary && plan && (
          <Results
            lang={lang}
            result={result}
            plan={plan}
            items={items}
            setItems={setItems}
            layout={layout}
            setLayout={setLayout}
            instances={instances}
            colorFor={colorFor}
            boundary={boundary}
            saved={{
              id: planId,
              name: planName,
              setName: setPlanName,
              existing,
              answers,
              onSaved: (id, list) => {
                setPlanId(id);
                setPlans(list);
              },
            }}
          />
        )}
      </div>

      <SavedPlans lang={lang} plans={plans} onOpen={openPlan} onChange={setPlans} />
    </div>
  );
}

function SavedPlans({
  lang,
  plans,
  onOpen,
  onChange,
}: {
  lang: Lang;
  plans: SavedPlan[];
  onOpen: (p: SavedPlan) => void;
  onChange: (p: SavedPlan[]) => void;
}) {
  const t = getMyLand(lang);
  if (!plans.length) return null;
  return (
    <section className="no-print mx-auto max-w-6xl px-5 pb-16">
      <h2 className="font-display text-2xl font-bold text-forest">{t.saveTitle}</h2>
      <p className="mt-1 text-sm text-ink/60">{t.saveHelp}</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-paper p-4 ring-1 ring-forest/10">
            <div>
              <div className="font-medium text-forest">{p.name}</div>
              <div className="text-xs text-ink/55">
                {new Date(p.savedAt).toLocaleString(lang === "fa" ? "fa-IR" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}
              </div>
            </div>
            <div className="flex gap-2 text-sm">
              <button onClick={() => onOpen(p)} className="rounded-full bg-forest px-3 py-1 text-sand">
                {t.load}
              </button>
              <button
                onClick={async () => onChange((await import("@/lib/plans")).deletePlan(p.id))}
                className="rounded-full px-2 py-1 text-ink/50 hover:text-clay"
              >
                {t.delete}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-semibold text-forest">{title}</h2>
      {children}
    </section>
  );
}

function Button({
  children,
  onClick,
  primary,
  active,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full px-4 py-2 text-sm transition disabled:opacity-40 ${
        primary || active ? "bg-forest text-sand hover:bg-forest-deep" : "text-forest ring-1 ring-forest/25 hover:bg-forest/5"
      }`}
    >
      {children}
    </button>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-ink/65">
      {label}
      <input
        type="number"
        min={0}
        step={step}
        value={value}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        className="rounded-lg border border-forest/15 bg-paper px-2 py-1 text-sm text-ink"
      />
    </label>
  );
}
