import Link from "next/link";
import type { Lang } from "@/i18n/locales";
import { getSite } from "@/i18n/site";
import { LanguageSwitch } from "./LanguageSwitch";
import { LeafMark } from "./Logo";
import { NavLinks } from "./NavLinks";

export function SiteHeader({ lang }: { lang: Lang }) {
  const t = getSite(lang);
  const items = [
    { href: `/${lang}/plants`, label: t.nav.plants },
    { href: `/${lang}/soils`, label: t.nav.soils },
    { href: `/${lang}/my-land`, label: t.nav.myLand },
    { href: `/${lang}/my-city`, label: t.nav.myCity },
    { href: `/${lang}/contact`, label: t.nav.contact },
  ];
  return (
    <header className="no-print sticky top-0 z-40 border-b border-forest/10 bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <Link href={`/${lang}`} className="flex items-center gap-2 text-forest">
          <LeafMark className="h-8 w-8" />
          <span className="font-display text-xl font-bold tracking-tight">{t.name}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <NavLinks items={items} />
          <LanguageSwitch lang={lang} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ lang }: { lang: Lang }) {
  const t = getSite(lang);
  return (
    <footer className="no-print bg-forest-deep text-sand/80">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 md:grid-cols-[1fr_2fr]">
        <div className="flex items-start gap-3">
          <LeafMark className="h-10 w-10 text-ochre" />
          <div>
            <div className="font-display text-lg font-bold text-sand">{t.name}</div>
            <p className="text-sm">{t.footer.tagline}</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 text-sm">
          <p className="leading-relaxed">{t.footer.disclaimer}</p>
          <Link href={`/${lang}/sources`} className="w-fit text-ochre underline-offset-4 hover:underline">
            {t.footer.sources}
          </Link>
        </div>
      </div>
    </footer>
  );
}
