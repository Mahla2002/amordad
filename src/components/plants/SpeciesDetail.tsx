"use client";

import { useEffect } from "react";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { getPlan } from "@/i18n/plan";
import { FALLBACK_CLIMATE } from "@/lib/assessment";
import { plantingMonths } from "@/lib/calendar";
import { crops, irrigationMethods, sources, zoneById } from "@/lib/data";
import type { Species } from "@/lib/types";

export function SpeciesDetail({ species: s, lang, onClose }: { species: Species; lang: Lang; onClose: () => void }) {
  const t = getSite(lang).species;
  const L = getLabels(lang);
  const tp = getPlan(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const crop = s.crop ? crops[s.crop] : undefined;
  const fmtKg = (v: number) => (crop?.unit === "m2" && v < 0.01 ? `${n(v * 1000, 2)} g` : `${n(v, v < 1 ? 2 : 1)} kg`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-forest-deep/40 backdrop-blur-sm" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={s.names[lang]}
        className="h-full w-full max-w-xl overflow-y-auto bg-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="contour-bg bg-sand px-7 pb-6 pt-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-sm text-sage">
                {L.form[s.form]} · {L.leafHabit[s.leafHabit]} · {s.family}
              </div>
              <h2 className="font-display mt-1 text-3xl font-bold text-forest">{s.names[lang]}</h2>
              <div className="mt-1 italic text-ink/70" dir="ltr">
                {s.scientificName}
              </div>
              {lang === "fa" && <div className="text-sm text-ink/60">{s.names.en}</div>}
            </div>
            <button
              onClick={onClose}
              className="rounded-full border border-forest/20 px-3 py-1 text-sm text-forest hover:bg-forest/10"
            >
              {t.close}
            </button>
          </div>
          <p className="mt-4 leading-relaxed text-ink/85">{s.notes[lang]}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {s.zones.map((z) => (
              <span
                key={z}
                className="rounded-full px-3 py-1 text-xs text-white"
                style={{ backgroundColor: zoneById.get(z)?.color }}
              >
                {zoneById.get(z)?.short[lang]}
              </span>
            ))}
            <span className="rounded-full bg-forest/10 px-3 py-1 text-xs text-forest">{L.status[s.status]}</span>
            {s.grafted && <span className="rounded-full bg-ochre/25 px-3 py-1 text-xs text-forest">{L.grafted}</span>}
          </div>
        </div>

        <div className="flex flex-col gap-6 px-7 py-6 text-sm">
          <Section title={t.distribution}>
            <p>{s.distribution[lang]}</p>
          </Section>

          <div className="grid grid-cols-2 gap-3">
            <Fact label={t.height} value={`${n(s.matureHeightM, 1)} m`} />
            <Fact label={t.canopy} value={`${n(s.canopyDiameterM, 1)} m`} />
            <Fact label={t.growth} value={L.growthRate[s.growthRate]} />
            <Fact label={t.hardiness} value={`${n(s.minTempC)} °C`} />
          </div>

          <Section title={tp.plantingTitle}>
            <p className="mb-3 text-xs leading-relaxed text-ink/70">{tp.plantingNotes[s.planting.type]}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="pe-2 text-start font-normal text-ink/55">{tp.byZone}</th>
                    {L.months.map((m, i) => (
                      <th key={m} className="px-0.5 text-center font-normal text-ink/55" title={L.monthsAlt[i] || undefined}>
                        {m.slice(0, lang === "fa" ? 3 : 1)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.zones.map((z) => {
                    const months = plantingMonths(s, FALLBACK_CLIMATE[z]);
                    return (
                      <tr key={z}>
                        <td className="whitespace-nowrap py-0.5 pe-2">
                          <span className="me-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: zoneById.get(z)?.color }} />
                          {zoneById.get(z)?.short[lang]}
                        </td>
                        {L.months.map((m, i) => (
                          <td key={m} className="px-0.5 py-0.5">
                            <span
                              className={`block h-3 rounded-sm ${months.includes(i + 1) ? "bg-forest" : "bg-forest/10"}`}
                              title={months.includes(i + 1) ? `${tp.plantIn}: ${L.monthsLong[i]}` : undefined}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  {(s.phenology.blossom.length > 0 || s.phenology.fruit.length > 0) && (
                    <>
                      {[
                        [L.flowers, s.phenology.blossom, s.phenology.blossomColor],
                        [L.fruit, s.phenology.fruit, s.phenology.fruitColor],
                      ].map(([label, months, color]) =>
                        (months as number[]).length ? (
                          <tr key={label as string}>
                            <td className="whitespace-nowrap py-0.5 pe-2 text-ink/60">{label as string}</td>
                            {L.months.map((m, i) => (
                              <td key={m} className="px-0.5 py-0.5">
                                <span
                                  className="block h-3 rounded-full ring-1 ring-ink/5"
                                  style={{ backgroundColor: (months as number[]).includes(i + 1) ? (color as string) : "transparent" }}
                                />
                              </td>
                            ))}
                          </tr>
                        ) : null,
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </Section>

          {crop && (
            <Section title={tp.yieldTitle}>
              <p className="text-xs text-ink/60">
                {crop.product[lang]} · {crop.unit === "plant" ? tp.yieldPerPlant : tp.yieldPerM2}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                {(
                  [
                    [tp.yieldMin, crop.min],
                    [tp.yieldLikely, crop.likely],
                    [tp.yieldMax, crop.max],
                  ] as const
                ).map(([label, v], i) => (
                  <div key={label} className={`rounded-xl p-2 ${i === 1 ? "bg-forest text-sand" : "bg-sand/70"}`}>
                    <div className={`text-[11px] ${i === 1 ? "text-sand/75" : "text-ink/60"}`}>{label}</div>
                    <div className="font-display font-bold">{fmtKg(v)}</div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-ink/70">
                {crop.firstBearing > 0 && crop.unit === "plant"
                  ? tp.firstHarvest.replace("{n}", n(crop.firstBearing)).replace("{m}", n(crop.fullBearing))
                  : tp.seasonHarvest}{" "}
                {crop.note[lang]}
              </p>
              <div className="mt-2 text-xs text-ink/60">{tp.yieldFactors}:</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {crop.factors.map((f) => (
                  <span key={f} className="rounded-full bg-sage/10 px-2 py-0.5 text-[11px] text-forest">
                    {tp.factors[f]}
                  </span>
                ))}
              </div>
            </Section>
          )}

          {s.varieties.length > 0 && (
            <Section title={L.varieties}>
              <ul className="list-disc ps-5 text-sm leading-relaxed text-ink/80">
                {s.varieties.map((v) => (
                  <li key={v.en}>{v[lang]}</li>
                ))}
              </ul>
            </Section>
          )}

          <Section title={t.water}>
            <p>
              <strong className="text-forest">{L.waterNeed[s.waterNeed]}</strong> · {n(s.cropCoefficient * 100)}% {L.wucols}
            </p>
          </Section>

          <Section title={t.irrigation}>
            <ul className="flex flex-col gap-2">
              {s.irrigation.map((m) => (
                <li key={m}>
                  <strong className="text-forest">{irrigationMethods[m].name[lang]}</strong>
                  <span className="text-ink/75"> · {irrigationMethods[m].text[lang]}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t.soil}>
            <div className="grid grid-cols-2 gap-3">
              <Fact label={t.textures} value={s.soilTextures.map((x) => L.texture[x]).join(lang === "fa" ? "، " : ", ")} />
              <Fact label={t.ph} value={`${n(s.phRange[0], 1)} – ${n(s.phRange[1], 1)}`} />
              <Fact label={t.depth} value={`${n(s.minSoilDepthCm)} cm`} />
            </div>
          </Section>

          <Section title={t.tolerances}>
            <div className="grid grid-cols-3 gap-3">
              <Meter label={t.heat} level={s.heatTolerance} text={L.tolerance[s.heatTolerance]} />
              <Meter label={t.salinity} level={s.salinityTolerance} text={L.tolerance[s.salinityTolerance]} />
              <Meter label={t.wind} level={s.windTolerance} text={L.tolerance[s.windTolerance]} />
            </div>
          </Section>

          <Section title={t.sources}>
            <p className="mb-2 text-xs text-clay">
              {t.confidence}: {L.confidence[s.confidence]} · {L.unverified}
            </p>
            <ol className="list-decimal ps-5 text-xs leading-relaxed text-ink/70" dir="ltr">
              {s.sources.map((id) => (
                <li key={id}>{sources[id]}</li>
              ))}
            </ol>
          </Section>
        </div>
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 font-semibold text-forest">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-sand/70 p-3">
      <div className="text-xs text-ink/60">{label}</div>
      <div className="mt-0.5 font-medium text-ink">{value}</div>
    </div>
  );
}

function Meter({ label, level, text }: { label: string; level: "low" | "medium" | "high"; text: string }) {
  const filled = level === "high" ? 3 : level === "medium" ? 2 : 1;
  return (
    <div className="rounded-xl bg-sand/70 p-3">
      <div className="text-xs text-ink/60">{label}</div>
      <div className="mt-1.5 flex gap-1">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= filled ? "bg-forest" : "bg-forest/15"}`} />
        ))}
      </div>
      <div className="mt-1 text-xs font-medium">{text}</div>
    </div>
  );
}
