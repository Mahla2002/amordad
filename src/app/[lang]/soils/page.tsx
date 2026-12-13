import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SoilsExplorer } from "@/components/soils/SoilsExplorer";
import { isLang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/soils">): Promise<Metadata> {
  const { lang } = await params;
  return { title: isLang(lang) ? getSite(lang).soils.title : "Soils" };
}

export default async function SoilsPage({ params }: PageProps<"/[lang]/soils">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getSite(lang).soils;
  return (
    <main>
      <section className="contour-bg bg-sand">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h1 className="font-display text-4xl font-bold text-forest md:text-5xl">{t.title}</h1>
          <p className="mt-5 max-w-3xl text-lg leading-relaxed text-ink/80">{t.intro}</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-12">
        <SoilsExplorer lang={lang} />
      </section>
    </main>
  );
}
