import Link from "next/link";
import { notFound } from "next/navigation";
import { LeafMark } from "@/components/site/Logo";
import { isLang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";

const STEP_ICONS = [
  <path key="pin" d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />,
  <path key="lens" d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M16 16l5 5" />,
  <path key="leaf" d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14Z M5 19l8-8" />,
  <path key="grow" d="M12 21v-8 M12 13c-4 0-6-3-6-6 3 0 6 2 6 6Z M12 11c0-4 3-6 6-6 0 3-2 6-6 6Z M7 21h10" />,
];

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getSite(lang).home;
  const links = { plants: `/${lang}/plants`, soils: `/${lang}/soils`, myLand: `/${lang}/my-land` } as const;

  return (
    <main>
      <section className="contour-bg relative overflow-hidden bg-ochre">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-[1.3fr_1fr] md:py-28">
          <div className="flex flex-col gap-6">
            <span className="text-sm font-medium tracking-wide text-forest/80">{t.eyebrow}</span>
            <h1 className="font-display text-6xl font-bold tracking-tight text-forest md:text-7xl">{t.title}</h1>
            <p className="max-w-xl text-xl leading-relaxed text-forest-deep md:text-2xl">{t.subtitle}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={links.myLand}
                className="rounded-full bg-forest px-6 py-3 font-medium text-sand shadow-sm transition hover:bg-forest-deep"
              >
                {t.ctaPlan}
              </Link>
              <Link
                href={links.plants}
                className="rounded-full border border-forest/40 px-6 py-3 font-medium text-forest transition hover:bg-forest/10"
              >
                {t.ctaExplore}
              </Link>
            </div>
          </div>
          <div className="flex flex-col items-center gap-4 text-forest">
            <LeafMark className="h-56 w-56 md:h-72 md:w-72" />
            <p className="max-w-xs text-center text-sm text-forest/80">{t.nameMeaning}</p>
          </div>
        </div>
      </section>

      <section className="bg-paper">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-3xl font-bold text-forest">{t.problemTitle}</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {t.problems.map((p, i) => (
              <div key={i} className="border-t-2 border-clay/70 pt-5">
                <div className="font-display text-3xl font-bold text-clay">{p.value}</div>
                <p className="mt-2 leading-relaxed text-ink/80">{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-forest text-sand">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-3xl font-bold">{t.stepsTitle}</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-4">
            {t.steps.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-3">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-sand/10 text-ochre">
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    {STEP_ICONS[i]}
                  </svg>
                </span>
                <h3 className="font-display text-xl font-semibold">
                  <span className="text-ochre">{(i + 1).toLocaleString(lang === "fa" ? "fa-IR" : "en-US")}. </span>
                  {s.title}
                </h3>
                <p className="leading-relaxed text-sand/80">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="contour-bg bg-sand">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-3xl font-bold text-forest">{t.exploreTitle}</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {t.explore.map((e) => (
              <Link
                key={e.key}
                href={links[e.key as keyof typeof links]}
                className="group flex flex-col justify-between gap-6 rounded-2xl bg-paper p-7 shadow-sm ring-1 ring-forest/10 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <h3 className="font-display text-xl font-semibold text-forest">{e.title}</h3>
                  <p className="mt-2 leading-relaxed text-ink/75">{e.text}</p>
                </div>
                <span className="text-2xl text-clay transition group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1">
                  →
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-paper">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="font-display text-3xl font-bold text-forest">{t.valuesTitle}</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {t.values.map((v) => (
              <div key={v.title} className="rounded-2xl border border-sage/30 p-6">
                <h3 className="font-display text-lg font-semibold text-forest">{v.title}</h3>
                <p className="mt-2 leading-relaxed text-ink/75">{v.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
