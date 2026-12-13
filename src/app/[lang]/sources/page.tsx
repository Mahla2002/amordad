import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { methods } from "@/i18n/methods";
import { sources } from "@/lib/data";

export async function generateMetadata({ params }: PageProps<"/[lang]/sources">): Promise<Metadata> {
  const { lang } = await params;
  return { title: isLang(lang) ? getSite(lang).sources.title : "Sources" };
}

export default async function SourcesPage({ params }: PageProps<"/[lang]/sources">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getSite(lang).sources;
  const m = methods[lang];
  return (
    <main className="mx-auto max-w-4xl px-5 py-16">
      <h1 className="font-display text-4xl font-bold text-forest">{t.title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-ink/80">{t.intro}</p>

      <h2 className="font-display mt-12 text-2xl font-semibold text-forest">{t.methods}</h2>
      <div className="mt-4 flex flex-col gap-5">
        {m.items.map((x) => (
          <section key={x.title} className="rounded-2xl bg-sand/60 p-5">
            <h3 className="font-semibold text-forest">{x.title}</h3>
            <p className="mt-1.5 leading-relaxed text-ink/85">{x.text}</p>
          </section>
        ))}
      </div>

      <h2 className="font-display mt-12 text-2xl font-semibold text-forest">{t.limitations}</h2>
      <ul className="mt-4 list-disc ps-6 leading-relaxed text-ink/85">
        {m.limitations.map((l) => (
          <li key={l} className="mt-1.5">
            {l}
          </li>
        ))}
      </ul>

      <h2 className="font-display mt-12 text-2xl font-semibold text-forest">{t.references}</h2>
      <ol className="mt-4 list-decimal ps-6 text-sm leading-relaxed text-ink/80" dir="ltr">
        {Object.entries(sources).map(([id, ref]) => (
          <li key={id} id={id} className="mt-1.5">
            {ref}
          </li>
        ))}
      </ol>
    </main>
  );
}
