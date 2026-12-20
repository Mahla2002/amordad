import { getLabels } from "@/i18n/labels";
import type { Lang } from "@/i18n/locales";
import { getPlan } from "@/i18n/plan";
import { monthRuns } from "@/lib/calendar";

/** Compact run of month names such as "Nov – Feb", with Iranian months as a tooltip in Persian. */
export function MonthChips({ months, lang }: { months: number[]; lang: Lang }) {
  const L = getLabels(lang);
  const t = getPlan(lang);
  if (!months.length) return <span className="text-clay">{t.noWindow}</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {monthRuns(months).map(([a, b]) => (
        <span
          key={`${a}-${b}`}
          className="rounded-full bg-sage/15 px-2 py-0.5 text-forest"
          title={lang === "fa" ? `${L.monthsAlt[a - 1]}${a !== b ? ` … ${L.monthsAlt[b - 1]}` : ""}` : undefined}
        >
          {a === b ? L.months[a - 1] : `${L.months[a - 1]} – ${L.months[b - 1]}`}
        </span>
      ))}
    </span>
  );
}

