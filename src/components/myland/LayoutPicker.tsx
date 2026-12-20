"use client";

import { formatNumber, type Lang } from "@/i18n/locales";
import { getPlan } from "@/i18n/plan";
import type { LayoutId } from "@/lib/blueprint";
import { rankLayouts } from "@/lib/plan";
import type { SiteAssessment } from "@/lib/types";

/** Small schematic of each layout: dots are plants, the dashed area stays open, bands are paths. */
function Diagram({ id }: { id: LayoutId }) {
  const dots: [number, number, number][] = [];
  const add = (x: number, y: number, r = 5) => dots.push([x, y, r]);
  switch (id) {
    case "grid":
      for (let x = 12; x < 100; x += 17) for (let y = 12; y < 60; y += 16) add(x, y, 4.5);
      break;
    case "triangular":
      for (let row = 0, y = 10; y < 62; y += 13, row++) for (let x = 10 + (row % 2) * 8.5; x < 100; x += 17) add(x, y, 4.5);
      break;
    case "perimeter":
      for (let x = 10; x < 100; x += 13) {
        add(x, 9);
        add(x, 55);
      }
      for (let y = 22; y < 50; y += 13) {
        add(9, y);
        add(97, y);
      }
      break;
    case "clusters":
      for (const [cx, cy] of [
        [22, 20],
        [80, 18],
        [50, 48],
      ])
        for (const [dx, dy] of [
          [0, 0],
          [9, 3],
          [-8, 5],
          [3, -8],
          [-3, 10],
        ])
          add(cx + dx, cy + dy, 4.5);
      break;
    case "avenue":
      for (let x = 10; x < 100; x += 13) {
        add(x, 22, 4.5);
        add(x, 42, 4.5);
      }
      break;
    default:
      for (const [x, y, r] of [
        [12, 52, 7],
        [30, 48, 6],
        [16, 32, 5],
        [52, 54, 6],
        [74, 50, 5],
        [92, 40, 4],
        [36, 22, 4],
        [64, 28, 3.5],
        [88, 14, 3],
        [10, 12, 3.5],
      ])
        add(x, y, r);
  }
  return (
    <svg viewBox="0 0 106 64" className="h-20 w-full" aria-hidden>
      <rect x="1" y="1" width="104" height="62" rx="6" fill="#efe6d2" stroke="#1e4a2f" strokeOpacity="0.25" />
      {id === "perimeter" && <rect x="22" y="18" width="62" height="28" rx="6" fill="#faf7f0" stroke="#5f8c7e" strokeDasharray="2 2" />}
      {id === "clusters" && <ellipse cx="52" cy="24" rx="12" ry="7" fill="#faf7f0" stroke="#5f8c7e" strokeDasharray="2 2" />}
      {id === "avenue" && <rect x="1" y="29" width="104" height="6" fill="#d8c7a4" />}
      {dots.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 3 === 0 ? "#2f6b3a" : i % 3 === 1 ? "#6b8e3d" : "#5f8c7e"} opacity="0.9" />
      ))}
    </svg>
  );
}

export function LayoutPicker({
  lang,
  site,
  layout,
  setLayout,
}: {
  lang: Lang;
  site: SiteAssessment;
  layout: LayoutId;
  setLayout: (l: LayoutId) => void;
}) {
  const t = getPlan(lang);
  const n = (x: number) => formatNumber(x, lang);
  const options = rankLayouts(site.answers.landUse, site.answers.priorities);
  const sep = lang === "fa" ? "، " : ", ";
  return (
    <div id="layout" className="mt-10">
      <h2 className="font-display text-3xl font-bold text-forest">{t.layoutTitle}</h2>
      <p className="mt-2 max-w-3xl text-sm text-ink/65">{t.layoutHelp}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {options.map((o) => {
          const on = o.id === layout;
          return (
            <button
              key={o.id}
              onClick={() => setLayout(o.id)}
              aria-pressed={on}
              className={`flex flex-col gap-2 rounded-2xl p-4 text-start transition ${
                on ? "bg-forest text-sand shadow-md" : "bg-paper ring-1 ring-forest/10 hover:shadow-md"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className={`font-display font-semibold ${on ? "text-sand" : "text-forest"}`}>{t.layouts[o.id]}</span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`font-display text-lg font-bold ${on ? "text-ochre-soft" : "text-clay"}`}>{n(o.score)}</span>
                  {o.recommended && (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] ${on ? "bg-ochre text-forest-deep" : "bg-ochre/25 text-forest"}`}>
                      {t.recommended}
                    </span>
                  )}
                </span>
              </div>
              <div className={`rounded-xl ${on ? "bg-sand/90" : ""}`}>
                <Diagram id={o.id} />
              </div>
              <p className={`text-xs leading-relaxed ${on ? "text-sand/85" : "text-ink/70"}`}>{t.layoutWhy[o.id]}</p>
              <div className={`mt-auto flex flex-col gap-1 text-[11px] ${on ? "text-sand/80" : "text-ink/60"}`}>
                <span>
                  {t.fitFor}: <strong>{t.fitLevels[o.landUseFit]}</strong>
                </span>
                {o.serves.length > 0 && (
                  <span>
                    {t.serves}: <strong>{o.serves.map((p) => t.priorities[p]).join(sep)}</strong>
                  </span>
                )}
                {o.weak.length > 0 && (
                  <span>
                    {t.weakFor}: {o.weak.map((p) => t.priorities[p]).join(sep)}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
