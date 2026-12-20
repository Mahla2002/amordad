import type { Bi, Species } from "./types";

/**
 * Land uses and the landscape strategy each one implies. The design engine reads the profile, so a backyard, a park
 * and an orchard get different structure, spacing and plant choices rather than the same pattern.
 */

export type PurposeGroup = "public" | "commercial" | "residential" | "productive" | "special";
export const PURPOSE_GROUPS: PurposeGroup[] = ["public", "commercial", "residential", "productive", "special"];

export type ConceptId =
  | "geometric"
  | "natural"
  | "mixedOrchard"
  | "decorative"
  | "productive"
  | "shade"
  | "walking"
  | "modern"
  | "biodiversity";
export const CONCEPTS: ConceptId[] = [
  "natural",
  "geometric",
  "shade",
  "walking",
  "decorative",
  "modern",
  "biodiversity",
  "mixedOrchard",
  "productive",
];

/** Plant traits a purpose avoids. */
export type Avoid = "thorny" | "toxic" | "fruitDrop" | "allergenic" | "aggressiveRoots" | "lowBranches" | "tall";

export type PathStyle = "none" | "loop" | "axis" | "cross" | "edge" | "meander";

export interface DesignProfile {
  /** Share of the plot kept as open lawn, plaza or play space in the centre (0–0.6). */
  open: number;
  openKind: "lawn" | "plaza" | "play" | "sport" | "none";
  paths: PathStyle;
  pathWidthM: number;
  /** Clear strip along the boundary (sight lines next to roads, access for machines), m. */
  edgeClearM: number;
  seating: boolean;
  /** Target canopy cover of the planted area (before water limits). */
  cover: number;
  prefer: { evergreen?: number; shade?: number; flowering?: number; fruit?: number; lowWater?: number; native?: number; screen?: number };
  avoid: Avoid[];
  concepts: ConceptId[];
}

export interface Purpose {
  id: string;
  group: PurposeGroup;
  name: Bi;
  strategy: Bi;
  profile: DesignProfile;
  /** Most plants of each role in the starting mix. */
  caps: Partial<Record<"canopy" | "accent" | "screen" | "fruit" | "shrub" | "ground", number>>;
  /** Vegetables or field crops added to the starting mix. */
  crops: number;
  /** Crop beds of the productive concept: share of the plot's depth, bed width and path width (m). */
  beds?: { share: number; widthM: number; pathM: number };
  /** Why the purpose's first concept is the recommended layout. */
  why: Bi;
  /** Words (both languages) that point to this purpose in a typed description. */
  keywords: string[];
}

type PurposeExtra = Pick<Purpose, "caps" | "crops" | "beds" | "why" | "keywords">;

const P = (
  id: string,
  group: PurposeGroup,
  en: string,
  fa: string,
  strategyEn: string,
  strategyFa: string,
  profile: DesignProfile,
  extra: PurposeExtra,
): Purpose => ({ id, group, name: { en, fa }, strategy: { en: strategyEn, fa: strategyFa }, profile, ...extra });

/**
 * The land uses offered for now: four clear purposes, each with its own design rules. Special places (roads,
 * hospitals, commercial sites, landmarks…) are left out on purpose until they get proper design work of their own.
 */
export const PURPOSES: Purpose[] = [
  P("residential", "residential", "Home garden or backyard", "باغچه یا حیاط خانه",
    "A garden for the family: a lawn to sit and play on, shade on the sunny south and west, privacy shrubs along the edges, flowering plants near the paths and a few fruit trees.",
    "باغچه‌ای برای خانواده: چمنی برای نشستن و بازی، سایه در ضلع آفتابی جنوب و غرب، درختچه‌های حریم در لبه‌ها، گیاهان گلدار کنار مسیر و چند درخت میوه.",
    { open: 0.28, openKind: "lawn", paths: "meander", pathWidthM: 1.2, edgeClearM: 0.5, seating: true, cover: 0.35, prefer: { shade: 1, fruit: 1, flowering: 1.5, screen: 1 }, avoid: ["toxic", "aggressiveRoots", "tall"], concepts: ["natural", "decorative", "geometric", "mixedOrchard"] },
    {
      caps: { canopy: 1, accent: 2, screen: 1, fruit: 2, shrub: 2, ground: 1 },
      crops: 0,
      why: {
        en: "A home garden is lived in: the lawn stays open for the family, shade trees sit where the summer sun is strongest, and smaller flowering and fruit trees fill the rest at a scale that suits a house.",
        fa: "باغچهٔ خانه محل زندگی است: چمن برای خانواده باز می‌ماند، درختان سایه‌دار جایی می‌نشینند که آفتاب تابستان تندتر است و درختان گلدار و میوهٔ کوچک‌تر بقیه را با مقیاسی متناسب با خانه پر می‌کنند.",
      },
      keywords: ["home", "house", "backyard", "yard", "garden", "villa", "courtyard", "family", "private", "خانه", "حیاط", "باغچه", "ویلا", "منزل", "شخصی"],
    }),
  P("orchard", "productive", "Orchard", "باغ میوه",
    "Fruit trees in straight rows at their proper planting distance, grouped by water need so one drip line serves one row, with a service lane and a windbreak on the edge.",
    "درختان میوه در ردیف‌های مستقیم با فاصلهٔ کاشت درست، گروه‌بندی‌شده بر پایهٔ نیاز آبی تا هر خط قطره‌ای یک ردیف را آبیاری کند، با راه سرویس و بادشکن در لبه.",
    { open: 0, openKind: "none", paths: "axis", pathWidthM: 3, edgeClearM: 1.5, seating: false, cover: 0.6, prefer: { fruit: 3 }, avoid: [], concepts: ["mixedOrchard", "geometric"] },
    {
      caps: { fruit: 4, screen: 1 },
      crops: 0,
      why: {
        en: "An orchard is about harvest: rows give every tree full sun and the right spacing, let one drip line water each row, and leave lanes for pruning and picking.",
        fa: "باغ میوه برای برداشت است: ردیف‌ها به هر درخت آفتاب کامل و فاصلهٔ درست می‌دهند، هر ردیف با یک خط قطره‌ای آبیاری می‌شود و راه برای هرس و چیدن می‌ماند.",
      },
      keywords: ["orchard", "fruit", "fruits", "pistachio", "pomegranate", "citrus", "باغ", "میوه", "پسته", "انار", "مرکبات", "سیب", "گردو"],
    }),
  P("park", "public", "Park or public green space", "پارک یا فضای سبز عمومی",
    "A place for people: open lawns, a shaded walking loop with benches, large shade trees and native groves.",
    "مکانی برای مردم: چمن‌های باز، مسیر پیاده‌روی حلقوی و سایه‌دار با نیمکت، درختان بزرگ سایه‌گستر و بیشه‌های بومی.",
    { open: 0.3, openKind: "lawn", paths: "loop", pathWidthM: 2.5, edgeClearM: 1, seating: true, cover: 0.4, prefer: { shade: 1.5, native: 1, flowering: 0.5 }, avoid: ["thorny", "toxic", "fruitDrop"], concepts: ["walking", "natural", "shade", "biodiversity"] },
    {
      caps: { canopy: 3, accent: 2, screen: 1, fruit: 0, shrub: 2, ground: 1 },
      crops: 0,
      why: {
        en: "A park is used by many people at once: a shaded loop path with benches lets everyone walk and rest, and the open lawn in the middle stays free for play and gatherings.",
        fa: "پارک را همزمان افراد زیادی استفاده می‌کنند: مسیر حلقوی سایه‌دار با نیمکت به همه امکان قدم زدن و استراحت می‌دهد و چمن باز میانی برای بازی و گردهمایی آزاد می‌ماند.",
      },
      keywords: ["park", "public", "green", "city", "urban", "recreation", "playground", "پارک", "عمومی", "شهری", "تفریح", "فضای", "سبز", "بازی"],
    }),
  P("agricultural", "productive", "Farm plot (crops and vegetables)", "زمین کشاورزی (زراعت و سبزی)",
    "Most of the land in crop and vegetable beds in full sun, with a shelterbelt of hardy trees on the edges against wind and dust.",
    "بیشتر زمین زیر باغچه‌های زراعت و سبزی در آفتاب کامل، با کمربند حفاظتی از درختان مقاوم در لبه‌ها در برابر باد و گرد و غبار.",
    { open: 0, openKind: "none", paths: "edge", pathWidthM: 1, edgeClearM: 0, seating: false, cover: 0.1, prefer: { lowWater: 1, screen: 1, fruit: 1 }, avoid: ["tall"], concepts: ["productive", "mixedOrchard"] },
    {
      caps: { screen: 1, fruit: 1, canopy: 1 },
      crops: 3,
      beds: { share: 0.8, widthM: 2.4, pathM: 0.6 },
      why: {
        en: "On a farm plot the crops come first: beds run in full sun with narrow paths between them, and trees are kept to the edge as a windbreak so they never shade the crops.",
        fa: "در زمین کشاورزی محصول اولویت دارد: باغچه‌ها در آفتاب کامل با مسیرهای باریک میانشان هستند و درختان فقط در لبه به‌عنوان بادشکن می‌مانند تا روی محصول سایه نیندازند.",
      },
      keywords: ["farm", "field", "crop", "crops", "vegetable", "vegetables", "wheat", "agriculture", "tomato", "مزرعه", "زراعت", "زراعی", "کشاورزی", "سبزی", "گندم", "گوجه", "صیفی"],
    }),
];

export const purposeById = new Map(PURPOSES.map((p) => [p.id, p]));
export const getPurpose = (id: string | undefined) => purposeById.get(id ?? "") ?? purposeById.get("residential")!;

/** Best matching purpose for free text, by keywords in both languages; a home garden when nothing matches. */
export function matchPurpose(text: string): Purpose {
  const words = text
    .toLowerCase()
    .split(/[\s,.;:!?،؛()]+/)
    .filter((w) => w.length > 1);
  let best = getPurpose("residential");
  let bestScore = 0;
  for (const p of PURPOSES) {
    const score = words.reduce((s, w) => s + (p.keywords.some((k) => w === k || (k.length > 3 && w.startsWith(k))) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------
// Plant traits used by purposes

const has = (id: string, list: string[]) => list.some((x) => id === x || id.startsWith(`${x}-`));
const THORNY = ["berberis", "rosa", "crataegus", "ziziphus", "prosopis", "vachellia", "hippophae", "capparis", "lycium", "amygdalus", "astragalus", "ilex", "elaeagnus", "gleditsia", "citrus", "nitraria", "calligonum"];
const TOXIC = ["nerium", "calotropis", "taxus", "ruscus", "danae"];
const ALLERGENIC = ["cupressus", "juniperus", "platanus", "olea", "morus", "betula", "populus", "ailanthus"];
const ROOTS = ["populus", "salix", "ficus", "platanus", "ulmus", "tamarix", "pterocarya", "morus", "juglans"];

export function traitsOf(s: Species): Avoid[] {
  const out: Avoid[] = [];
  if (has(s.id, THORNY)) out.push("thorny");
  if (has(s.id, TOXIC)) out.push("toxic");
  if (has(s.id, ALLERGENIC)) out.push("allergenic");
  if (has(s.id, ROOTS)) out.push("aggressiveRoots");
  if (s.form === "tree" && (s.crop || s.phenology.fruit.length) && s.id !== "phoenix-dactylifera" && !s.id.startsWith("citrus"))
    out.push("fruitDrop");
  if (s.form === "tree" && (s.phenology.shape === "spreading" || s.phenology.shape === "weeping") && s.matureHeightM < 8) out.push("lowBranches");
  if (s.matureHeightM > 10) out.push("tall");
  return out;
}

export function conflicts(s: Species, purpose: Purpose): Avoid[] {
  const t = traitsOf(s);
  return purpose.profile.avoid.filter((a) => t.includes(a));
}

/** 0–1 how well a plant suits a purpose's preferences (ignores site fit). */
export function purposeFit(s: Species, purpose: Purpose): number {
  const p = purpose.profile.prefer;
  let score = 0.5;
  const w = (k: keyof DesignProfile["prefer"]) => p[k] ?? 0;
  if (s.leafHabit === "evergreen") score += 0.08 * w("evergreen");
  if (s.form === "tree") score += 0.06 * w("shade") * ({ low: 0, medium: 1, high: 2 })[s.shadeValue];
  if (s.phenology.blossom.length && s.phenology.blossomColor) score += 0.1 * w("flowering");
  if (s.crop) score += 0.12 * w("fruit");
  score += 0.04 * w("lowWater") * ({ very_low: 3, low: 2, medium: 1, high: 0 })[s.waterNeed];
  if (s.status === "native") score += 0.08 * w("native");
  if (s.leafHabit === "evergreen" && (s.form === "shrub" || s.phenology.shape === "conical" || s.phenology.shape === "columnar")) score += 0.1 * w("screen");
  score -= 0.3 * conflicts(s, purpose).length;
  return Math.max(0, Math.min(1.5, score));
}

// ---------------------------------------------------------------------------------------------------------------
// Ranking concepts for a purpose and the person's priorities

type PriorityId = "aesthetics" | "shade" | "paths" | "productivity" | "irrigation" | "maintenance" | "recreation" | "biodiversity";

/** How well each concept serves each priority (0 poor … 3 excellent). */
export const CONCEPT_PRIORITY: Record<ConceptId, Record<PriorityId, number>> = {
  natural: { aesthetics: 3, shade: 2, paths: 1, productivity: 1, irrigation: 1, maintenance: 2, recreation: 2, biodiversity: 3 },
  geometric: { aesthetics: 3, shade: 2, paths: 3, productivity: 1, irrigation: 3, maintenance: 1, recreation: 2, biodiversity: 1 },
  mixedOrchard: { aesthetics: 1, shade: 2, paths: 1, productivity: 3, irrigation: 3, maintenance: 3, recreation: 0, biodiversity: 1 },
  decorative: { aesthetics: 3, shade: 1, paths: 2, productivity: 0, irrigation: 1, maintenance: 0, recreation: 2, biodiversity: 2 },
  productive: { aesthetics: 1, shade: 0, paths: 1, productivity: 3, irrigation: 2, maintenance: 1, recreation: 0, biodiversity: 2 },
  shade: { aesthetics: 2, shade: 3, paths: 2, productivity: 0, irrigation: 1, maintenance: 2, recreation: 3, biodiversity: 1 },
  walking: { aesthetics: 2, shade: 3, paths: 3, productivity: 0, irrigation: 2, maintenance: 2, recreation: 2, biodiversity: 1 },
  modern: { aesthetics: 3, shade: 2, paths: 2, productivity: 0, irrigation: 3, maintenance: 3, recreation: 2, biodiversity: 0 },
  biodiversity: { aesthetics: 2, shade: 2, paths: 1, productivity: 1, irrigation: 1, maintenance: 2, recreation: 1, biodiversity: 3 },
};

export interface ConceptRank {
  id: ConceptId;
  score: number;
  recommended: boolean;
}

/**
 * The purpose's own concepts only, so a backyard never gets a park layout. The first one is the purpose's
 * recommended layout; priorities only reorder the alternatives after it.
 */
export function rankConcepts(purpose: Purpose, priorities: string[] = []): ConceptRank[] {
  const weights = priorities.map((_, i) => Math.max(1, 3 - i * 0.5));
  const maxP = weights.reduce((a, b) => a + b, 0) * 3 || 1;
  const list = purpose.profile.concepts.map((id, order) => {
    const fit = 1 - order * 0.12;
    const p = priorities.reduce((s, pr, i) => s + (CONCEPT_PRIORITY[id][pr as PriorityId] ?? 0) * weights[i], 0) / maxP;
    return { id, score: Math.round(100 * (priorities.length ? 0.7 * fit + 0.3 * p : fit)), recommended: order === 0 };
  });
  const others = list.slice(1).sort((a, b) => b.score - a.score);
  // The recommended layout is the best match for the purpose by definition, so it never scores below an alternative.
  const best = { ...list[0], score: Math.max(list[0].score, (others[0]?.score ?? 0) + 2) };
  return [best, ...others];
}

/** Goals used by species scoring, derived from the purpose. */
export function goalsFor(purpose: Purpose): ("agriculture" | "greenery" | "air" | "water")[] {
  const g: ("agriculture" | "greenery" | "air" | "water")[] = ["greenery"];
  if (purpose.group === "productive" || (purpose.profile.prefer.fruit ?? 0) >= 1) g.push("agriculture");
  if ((purpose.profile.prefer.evergreen ?? 0) >= 1 || (purpose.profile.prefer.screen ?? 0) >= 1) g.push("air");
  if ((purpose.profile.prefer.lowWater ?? 0) >= 1) g.push("water");
  return g;
}
