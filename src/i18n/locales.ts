export const LANGS = ["fa", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (x: string): x is Lang => (LANGS as readonly string[]).includes(x);
export const dirOf = (lang: Lang) => (lang === "fa" ? "rtl" : "ltr");

/** Picks the right language from a bilingual value. */
export function tr<T>(value: { fa: T; en: T }, lang: Lang): T {
  return value[lang];
}

export function formatNumber(n: number, lang: Lang, digits = 0): string {
  return new Intl.NumberFormat(lang === "fa" ? "fa-IR" : "en-US", { maximumFractionDigits: digits }).format(n);
}
