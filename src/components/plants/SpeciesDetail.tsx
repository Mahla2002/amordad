"use client";

import { useEffect } from "react";
import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { irrigationMethods, sources, zoneById } from "@/lib/data";
import type { Species } from "@/lib/types";

export function SpeciesDetail({ species: s, lang, onClose }: { species: Species; lang: Lang; onClose: () => void }) {
  const t = getSite(lang).species;
  const L = getLabels(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);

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
