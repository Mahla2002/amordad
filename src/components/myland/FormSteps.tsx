"use client";

import { getLabels } from "@/i18n/labels";
import { formatNumber, type Lang } from "@/i18n/locales";
import { getPlan } from "@/i18n/plan";
import { LAND_USES, PRIORITIES } from "@/lib/plan";
import type { MonthlyClimate, Priority, SiteAnswers, WaterSource, WaterSourceType } from "@/lib/types";
import { defaultSource, monthlySupply, SOURCE_TYPES } from "@/lib/water";

type SetAnswers = (fn: (a: SiteAnswers) => SiteAnswers) => void;

const FIELDS: Record<WaterSourceType, (keyof WaterSource)[]> = {
  well: ["flowLps", "hoursPerWeek"],
  municipal: ["m3PerMonth"],
  network: ["flowLps", "hoursPerTurn", "daysBetweenTurns"],
  seasonal: ["m3PerMonth"],
  rainwater: ["catchmentM2", "tankM3"],
  other: ["m3PerMonth"],
};

export function WaterStep({
  lang,
  answers,
  setAnswers,
  climate,
}: {
  lang: Lang;
  answers: SiteAnswers;
  setAnswers: SetAnswers;
  climate: MonthlyClimate[];
}) {
  const t = getPlan(lang);
  const L = getLabels(lang);
  const n = (x: number, d = 0) => formatNumber(x, lang, d);
  const water = answers.water ?? { sources: [], rainOnly: false };
  const set = (w: typeof water) => setAnswers((a) => ({ ...a, water: w }));
  const update = (id: string, patch: Partial<WaterSource>) =>
    set({ ...water, sources: water.sources.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const supply = monthlySupply(water.sources, climate);
  const year = supply.reduce((a, b) => a + b, 0);
  const peakIdx = 6; // July: the month of highest demand on most Iranian sites.

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink/70">{t.waterHelp}</p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={water.rainOnly}
          onChange={(e) => set({ ...water, rainOnly: e.target.checked, sources: e.target.checked ? [] : water.sources })}
          className="accent-[#1e4a2f]"
        />
        {t.rainOnly}
      </label>
      {water.rainOnly && <p className="text-xs text-clay">{t.rainOnlyNote}</p>}
      {!water.rainOnly && (
        <>
          {water.sources.map((s) => (
            <div key={s.id} className="flex flex-col gap-2 rounded-xl bg-paper p-3 text-sm ring-1 ring-sage/30">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={s.type}
                  onChange={(e) => update(s.id, { ...defaultSource(e.target.value as WaterSourceType, s.id) })}
                  className="flex-1 rounded-lg border border-forest/15 bg-paper px-2 py-1 font-medium text-forest"
                  aria-label={t.addSource}
                >
                  {SOURCE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t.sourceTypes[type]}
                    </option>
                  ))}
                </select>
                <button
                  className="text-xs text-ink/50 hover:text-clay"
                  onClick={() => set({ ...water, sources: water.sources.filter((x) => x.id !== s.id) })}
                >
                  {t.removeSource}
                </button>
              </div>
              <p className="text-xs text-ink/55">{t.sourceHelp[s.type]}</p>
              <div className="grid grid-cols-2 gap-2">
                {FIELDS[s.type].map((f) => (
                  <label key={f} className="flex flex-col gap-1 text-xs text-ink/65">
                    {t[f as "flowLps"]}
                    <input
                      type="number"
                      min={0}
                      step={f === "flowLps" ? 0.1 : 1}
                      value={(s[f] as number | undefined) ?? 0}
                      onChange={(e) => update(s.id, { [f]: Math.max(0, Number(e.target.value) || 0) })}
                      className="rounded-lg border border-forest/15 bg-paper px-2 py-1 text-sm text-ink"
                    />
                  </label>
                ))}
              </div>
              {s.type !== "rainwater" && (
                <div>
                  <div className="mb-1 text-xs text-ink/65">{t.monthsAvailable}</div>
                  <div className="grid grid-cols-6 gap-1" dir="ltr">
                    {L.months.map((m, i) => {
                      const on = s.months.includes(i + 1);
                      return (
                        <button
                          key={m}
                          aria-pressed={on}
                          title={L.monthsAlt[i] || undefined}
                          onClick={() =>
                            update(s.id, {
                              months: on ? s.months.filter((x) => x !== i + 1) : [...s.months, i + 1].sort((a, b) => a - b),
                            })
                          }
                          className={`rounded-md px-1 py-0.5 text-[11px] ${on ? "bg-sage text-paper" : "bg-sand text-ink/50"}`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <select
              value=""
              onChange={(e) => e.target.value && set({ ...water, sources: [...water.sources, defaultSource(e.target.value as WaterSourceType)] })}
              className="rounded-full border border-forest/25 bg-paper px-3 py-2 text-sm text-forest"
              aria-label={t.addSource}
            >
              <option value="">+ {t.addSource}</option>
              {SOURCE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t.sourceTypes[type]}
                </option>
              ))}
            </select>
          </div>
          {water.sources.length ? (
            <p className="rounded-lg bg-sage/10 px-3 py-2 text-xs text-forest">
              {t.supplySummary
                .replace("{peak}", n(supply[peakIdx]))
                .replace("{month}", L.monthsLong[peakIdx])
                .replace("{year}", n(year))}
            </p>
          ) : (
            <p className="text-xs text-ink/50">{t.waterUnknown}</p>
          )}
        </>
      )}
    </div>
  );
}

export function LandUseStep({ lang, answers, setAnswers }: { lang: Lang; answers: SiteAnswers; setAnswers: SetAnswers }) {
  const t = getPlan(lang);
  const n = (x: number) => formatNumber(x, lang);
  const pr = answers.priorities ?? [];
  const toggle = (p: Priority) =>
    setAnswers((a) => {
      const list = a.priorities ?? [];
      return { ...a, priorities: list.includes(p) ? list.filter((x) => x !== p) : [...list, p] };
    });
  const use = answers.landUse ?? "residential";
  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm text-ink/75">{t.landUse}</span>
      <div className="grid grid-cols-2 gap-2">
        {LAND_USES.map((u) => (
          <button
            key={u}
            onClick={() => setAnswers((a) => ({ ...a, landUse: u }))}
            aria-pressed={use === u}
            className={`rounded-xl px-3 py-2 text-start text-sm transition ${
              use === u ? "bg-forest text-sand shadow-sm" : "bg-paper text-forest ring-1 ring-forest/15 hover:bg-forest/5"
            }`}
          >
            {t.landUses[u]}
          </button>
        ))}
      </div>
      <p className="text-xs text-ink/60">{t.landUseNotes[use]}</p>
      <span className="mt-1 text-sm text-ink/75">{t.prioritiesTitle}</span>
      <p className="-mt-2 text-xs text-ink/55">{t.prioritiesHelp}</p>
      <div className="flex flex-wrap gap-2">
        {PRIORITIES.map((p) => {
          const i = pr.indexOf(p);
          return (
            <button
              key={p}
              onClick={() => toggle(p)}
              aria-pressed={i >= 0}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition ${
                i >= 0 ? "bg-sage text-paper" : "bg-paper text-forest ring-1 ring-forest/15 hover:bg-forest/5"
              }`}
            >
              {i >= 0 && <span className="grid h-5 w-5 place-items-center rounded-full bg-paper text-[11px] font-bold text-sage">{n(i + 1)}</span>}
              {t.priorities[p]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
