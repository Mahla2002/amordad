"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Lang } from "@/i18n/locales";

export function LanguageSwitch({ lang }: { lang: Lang }) {
  const pathname = usePathname() ?? `/${lang}`;
  const other: Lang = lang === "fa" ? "en" : "fa";
  const target = pathname.replace(/^\/(fa|en)(?=\/|$)/, `/${other}`);
  return (
    <Link
      href={target}
      hrefLang={other}
      className="rounded-full border border-forest/25 px-3 py-1 text-sm text-forest transition hover:bg-forest hover:text-sand"
    >
      {other === "fa" ? "فارسی" : "English"}
    </Link>
  );
}
