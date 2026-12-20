import type { Bi, Species } from "./types";

/**
 * Land uses and the landscape strategy each one implies. The design engine reads the profile, so a hospital, a
 * roadside and an orchard get different structure, spacing and plant choices rather than the same pattern.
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
}

const P = (
  id: string,
  group: PurposeGroup,
  en: string,
  fa: string,
  strategyEn: string,
  strategyFa: string,
  profile: DesignProfile,
): Purpose => ({ id, group, name: { en, fa }, strategy: { en: strategyEn, fa: strategyFa }, profile });

const shadeLawn: DesignProfile = {
  open: 0.3,
  openKind: "lawn",
  paths: "loop",
  pathWidthM: 2.5,
  edgeClearM: 1,
  seating: true,
  cover: 0.35,
  prefer: { shade: 1, native: 1, flowering: 0.5 },
  avoid: ["thorny", "toxic", "fruitDrop"],
  concepts: ["natural", "shade", "walking", "biodiversity"],
};
const roadside: DesignProfile = {
  open: 0,
  openKind: "none",
  paths: "none",
  pathWidthM: 0,
  edgeClearM: 2,
  seating: false,
  cover: 0.4,
  prefer: { evergreen: 1, lowWater: 1.5, native: 1 },
  avoid: ["fruitDrop", "aggressiveRoots", "lowBranches"],
  concepts: ["geometric", "natural", "modern"],
};

export const PURPOSES: Purpose[] = [
  // Public and urban
  P("park", "public", "Public park", "پارک عمومی",
    "Large shade trees around open lawns, a walking loop with benches, and native groves for wildlife.",
    "درختان سایه‌گستر دور چمن‌های باز، مسیر پیاده‌روی حلقوی با نیمکت و بیشه‌های بومی برای حیات‌وحش.",
    { ...shadeLawn, open: 0.3 }),
  P("urbanGreen", "public", "Urban green space or public garden", "فضای سبز شهری یا باغ عمومی",
    "A garden for strolling: flowering trees, layered planting and seating in shade.",
    "باغی برای قدم زدن: درختان گلدار، کاشت لایه‌ای و نشیمن در سایه.",
    { ...shadeLawn, open: 0.2, prefer: { flowering: 1, shade: 1, native: 1 }, concepts: ["decorative", "walking", "natural", "geometric"] }),
  P("roadside", "public", "Roadside or highway green corridor", "حاشیهٔ جاده یا کریدور سبز بزرگراه",
    "Hardy, low-water, deep-rooted trees in staggered rows, set back from the road for visibility and safety; evergreens catch traffic pollution.",
    "درختان مقاوم، کم‌آب و عمیق‌ریشه در ردیف‌های زیگزاگ، با فاصله از جاده برای دید و ایمنی؛ همیشه‌سبزها آلودگی ترافیک را می‌گیرند.",
    { ...roadside, edgeClearM: 3 }),
  P("sidewalk", "public", "Sidewalk or pedestrian street", "پیاده‌رو یا خیابان پیاده",
    "One line of high-crowned street trees with root-friendly spacing, shading the walking zone without blocking it.",
    "یک ردیف درخت خیابانی با تاج بالا و فاصلهٔ مناسب برای ریشه، که مسیر پیاده را سایه می‌دهد ولی سد نمی‌کند.",
    { ...roadside, paths: "axis", pathWidthM: 3, edgeClearM: 0.5, seating: true, prefer: { shade: 1.5, lowWater: 1 }, concepts: ["walking", "geometric", "modern"] }),
  P("trafficIsland", "public", "Traffic island, roundabout or road buffer", "جزیرهٔ ترافیکی، میدان یا حائل جاده",
    "Low shrubs and groundcovers at the edges keep drivers' sight lines clear; a few trees only in the middle.",
    "درختچه‌ها و پوشش‌های کوتاه در لبه‌ها دید رانندگان را باز نگه می‌دارند؛ چند درخت فقط در میانه.",
    { ...roadside, edgeClearM: 4, cover: 0.2, avoid: ["fruitDrop", "aggressiveRoots", "lowBranches", "tall"], concepts: ["modern", "geometric", "decorative"] }),
  P("plaza", "public", "Public square or urban plaza", "میدان یا پلازای شهری",
    "A paved centre for gatherings framed by a grid of shade trees (a bosque) with seating underneath.",
    "مرکز سنگ‌فرش برای گردهمایی که با شبکه‌ای از درختان سایه‌دار (بوسکه) و نشیمن زیر آن‌ها قاب گرفته شده است.",
    { open: 0.35, openKind: "plaza", paths: "cross", pathWidthM: 4, edgeClearM: 1, seating: true, cover: 0.35, prefer: { shade: 1.5, evergreen: 0.5 }, avoid: ["fruitDrop", "thorny", "aggressiveRoots"], concepts: ["modern", "geometric", "shade"] }),
  P("parking", "public", "Parking area", "پارکینگ",
    "Shade trees in planting strips between bays, cutting heat on cars and asphalt; no fruit or sticky sap over cars.",
    "درختان سایه‌دار در نوارهای کاشت بین جای پارک برای کاهش گرمای خودرو و آسفالت؛ بدون میوه یا شیرهٔ چسبنده روی خودروها.",
    { open: 0, openKind: "none", paths: "cross", pathWidthM: 6, edgeClearM: 1, seating: false, cover: 0.45, prefer: { shade: 2, lowWater: 1 }, avoid: ["fruitDrop", "aggressiveRoots", "lowBranches"], concepts: ["geometric", "shade", "modern"] }),
  P("campus", "public", "School or university campus", "حیاط مدرسه یا پردیس دانشگاه",
    "Open lawns for activities, shaded paths between buildings, and outdoor classroom groves.",
    "چمن باز برای فعالیت، مسیرهای سایه‌دار بین ساختمان‌ها و بیشه‌هایی برای کلاس در فضای باز.",
    { ...shadeLawn, open: 0.35, paths: "cross", avoid: ["thorny", "toxic"], concepts: ["walking", "shade", "natural", "biodiversity"] }),
  P("hospital", "public", "Hospital or healthcare facility", "بیمارستان یا مرکز درمانی",
    "Calm healing gardens: wide accessible paths, benches in shade, soft evergreen screens and gentle flowering plants; no thorns, toxic or strongly allergenic species.",
    "باغ‌های آرام درمانی: مسیرهای پهن و قابل دسترس، نیمکت در سایه، پرده‌های همیشه‌سبز نرم و گیاهان گلدار ملایم؛ بدون خار، گیاه سمی یا گیاه شدیداً حساسیت‌زا.",
    { open: 0.2, openKind: "lawn", paths: "loop", pathWidthM: 3, edgeClearM: 1, seating: true, cover: 0.35, prefer: { shade: 1, evergreen: 1, flowering: 1, screen: 1 }, avoid: ["thorny", "toxic", "allergenic", "fruitDrop"], concepts: ["walking", "decorative", "shade", "natural"] }),
  P("government", "public", "Government building or public institution", "ساختمان دولتی یا نهاد عمومی",
    "A formal, symmetrical setting with an entrance axis, clipped evergreens and avenue trees.",
    "فضایی رسمی و قرینه با محور ورودی، همیشه‌سبزهای فرم‌داده و درختان خیابانی.",
    { open: 0.15, openKind: "plaza", paths: "axis", pathWidthM: 4, edgeClearM: 1, seating: true, cover: 0.3, prefer: { evergreen: 1.5 }, avoid: ["fruitDrop", "thorny"], concepts: ["geometric", "modern", "decorative"] }),

  // Commercial and industrial
  P("commercial", "commercial", "Shopping centre or commercial complex", "مرکز خرید یا مجتمع تجاری",
    "Eye-catching flowering trees at entrances, shaded walkways for shoppers, and open space kept visible for shopfronts.",
    "درختان گلدار چشم‌نواز در ورودی‌ها، پیاده‌روهای سایه‌دار برای خریداران و فضای باز که دید ویترین‌ها را حفظ کند.",
    { open: 0.3, openKind: "plaza", paths: "axis", pathWidthM: 5, edgeClearM: 1, seating: true, cover: 0.3, prefer: { flowering: 1.5, shade: 1, evergreen: 0.5 }, avoid: ["fruitDrop", "thorny", "aggressiveRoots"], concepts: ["modern", "decorative", "geometric", "walking"] }),
  P("office", "commercial", "Office building or business campus", "ساختمان اداری یا پردیس کسب‌وکار",
    "Clean modern lines, a lunch lawn, shaded seating and low-maintenance planting.",
    "خطوط مدرن و ساده، چمنی برای استراحت، نشیمن سایه‌دار و کاشت کم‌نگهداری.",
    { open: 0.25, openKind: "lawn", paths: "cross", pathWidthM: 3, edgeClearM: 1, seating: true, cover: 0.3, prefer: { shade: 1, lowWater: 1, evergreen: 0.5 }, avoid: ["fruitDrop", "thorny"], concepts: ["modern", "geometric", "shade"] }),
  P("hotel", "commercial", "Hotel, resort or hospitality", "هتل، اقامتگاه یا مجموعهٔ گردشگری",
    "A lush, layered garden with flowering and fragrant plants, private nooks and a central lawn.",
    "باغی پربار و لایه‌ای با گیاهان گلدار و معطر، گوشه‌های دنج و چمن مرکزی.",
    { open: 0.25, openKind: "lawn", paths: "meander", pathWidthM: 2.5, edgeClearM: 0.5, seating: true, cover: 0.4, prefer: { flowering: 1.5, shade: 1, screen: 1 }, avoid: ["thorny", "toxic"], concepts: ["decorative", "natural", "walking", "geometric"] }),
  P("industrial", "commercial", "Industrial facility or factory grounds", "تأسیسات صنعتی یا محوطهٔ کارخانه",
    "Dense evergreen shelterbelts on the boundary to catch dust and noise, hardy low-water trees, and clear access lanes.",
    "بادشکن‌های انبوه همیشه‌سبز در مرز برای گرفتن گرد و صدا، درختان مقاوم و کم‌آب و راه‌های دسترسی باز.",
    { open: 0.3, openKind: "none", paths: "edge", pathWidthM: 6, edgeClearM: 0, seating: false, cover: 0.35, prefer: { evergreen: 1.5, lowWater: 1.5, screen: 1.5 }, avoid: ["fruitDrop"], concepts: ["natural", "geometric", "biodiversity"] }),
  P("logistics", "commercial", "Warehouse or logistics centre", "انبار یا مرکز لجستیک",
    "Perimeter screens and shade over staff areas, keeping truck lanes completely clear.",
    "پرده‌های گیاهی در محیط و سایه روی محل کارکنان، با راه‌های کامیون کاملاً باز.",
    { open: 0.45, openKind: "none", paths: "edge", pathWidthM: 8, edgeClearM: 0, seating: false, cover: 0.3, prefer: { evergreen: 1, lowWater: 2, screen: 1.5 }, avoid: ["fruitDrop", "lowBranches"], concepts: ["geometric", "natural"] }),

  // Residential and private
  P("residential", "residential", "Residential garden or backyard", "باغچه یا حیاط خانه",
    "A flexible family garden: a central lawn, shade on the south and west, privacy along the edges and a few fruit trees.",
    "باغچه‌ای انعطاف‌پذیر برای خانواده: چمن مرکزی، سایه در جنوب و غرب، حریم در لبه‌ها و چند درخت میوه.",
    { open: 0.35, openKind: "lawn", paths: "meander", pathWidthM: 1.5, edgeClearM: 0.5, seating: true, cover: 0.35, prefer: { shade: 1, fruit: 1, flowering: 1, screen: 1 }, avoid: ["toxic"], concepts: ["natural", "decorative", "mixedOrchard", "geometric"] }),
  P("apartment", "residential", "Apartment complex or shared courtyard", "مجتمع مسکونی یا حیاط مشترک",
    "Shared lawns and play corners, shaded benches and trees kept away from windows.",
    "چمن و گوشهٔ بازی مشترک، نیمکت‌های سایه‌دار و درختان با فاصله از پنجره‌ها.",
    { open: 0.3, openKind: "lawn", paths: "loop", pathWidthM: 2, edgeClearM: 2, seating: true, cover: 0.3, prefer: { shade: 1, flowering: 1 }, avoid: ["thorny", "toxic", "aggressiveRoots"], concepts: ["walking", "natural", "decorative"] }),
  P("villa", "residential", "Private villa or large estate", "ویلای شخصی یا باغ بزرگ",
    "A Persian-garden inspired layout: axial walks, rows of trees, an orchard section and flowering beds.",
    "چیدمانی الهام‌گرفته از باغ ایرانی: محورهای پیاده، ردیف درختان، بخش باغ میوه و باغچه‌های گل.",
    { open: 0.2, openKind: "lawn", paths: "cross", pathWidthM: 2.5, edgeClearM: 0.5, seating: true, cover: 0.4, prefer: { fruit: 1, flowering: 1, shade: 1, screen: 1 }, avoid: [], concepts: ["geometric", "mixedOrchard", "decorative", "natural"] }),
  P("rooftop", "residential", "Rooftop garden", "بام سبز",
    "Only small trees and shrubs in shallow soil, light weight, wind-hardy and low water; planters along the parapet.",
    "فقط درختان کوچک و درختچه در خاک کم‌عمق، سبک، مقاوم به باد و کم‌آب؛ گلدان‌ها در امتداد جان‌پناه.",
    { open: 0.3, openKind: "plaza", paths: "edge", pathWidthM: 1.2, edgeClearM: 0.5, seating: true, cover: 0.2, prefer: { lowWater: 2, flowering: 1 }, avoid: ["tall", "aggressiveRoots"], concepts: ["modern", "decorative", "productive"] }),

  // Agricultural and productive
  P("agricultural", "productive", "Orchard or fruit production", "باغ میوه یا تولید میوه",
    "Rows at each tree's planting distance, grouped by water need so one drip line serves one row; a windbreak on the edge.",
    "ردیف‌ها با فاصلهٔ کاشت هر درخت، گروه‌بندی‌شده بر پایهٔ نیاز آبی تا هر خط قطره‌ای یک ردیف را آبیاری کند؛ بادشکن در لبه.",
    { open: 0, openKind: "none", paths: "axis", pathWidthM: 3, edgeClearM: 1.5, seating: false, cover: 0.6, prefer: { fruit: 3 }, avoid: [], concepts: ["mixedOrchard", "productive", "geometric"] }),
  P("vegetable", "productive", "Vegetable garden", "باغچهٔ سبزی",
    "Raised beds in full sun with paths between them, fruit trees only on the north edge so they do not shade the beds.",
    "باغچه‌های بالا‌آمده در آفتاب کامل با مسیر بین آن‌ها و درختان میوه فقط در لبهٔ شمالی تا باغچه‌ها را سایه نیندازند.",
    { open: 0, openKind: "none", paths: "cross", pathWidthM: 1, edgeClearM: 0.5, seating: false, cover: 0.1, prefer: { fruit: 2 }, avoid: ["tall"], concepts: ["productive", "geometric", "mixedOrchard"] }),
  P("field", "productive", "Agricultural field", "زمین زراعی",
    "Mostly field crops in strips, with a shelterbelt of hardy trees on the windward edges.",
    "بیشتر محصولات زراعی در نوارها، با کمربند حفاظتی از درختان مقاوم در لبه‌های رو به باد.",
    { open: 0, openKind: "none", paths: "edge", pathWidthM: 4, edgeClearM: 0, seating: false, cover: 0.08, prefer: { lowWater: 1, screen: 1 }, avoid: [], concepts: ["productive", "mixedOrchard"] }),
  P("mixedProductive", "productive", "Mixed productive garden", "باغ تولیدی ترکیبی",
    "A food forest: fruit trees, berry shrubs and vegetables in layers, mixing beauty and harvest.",
    "جنگل غذایی: درختان میوه، درختچه‌های میوه‌دار و سبزی‌ها در لایه‌ها، ترکیب زیبایی و برداشت.",
    { open: 0.1, openKind: "lawn", paths: "meander", pathWidthM: 1.5, edgeClearM: 0.5, seating: true, cover: 0.45, prefer: { fruit: 2, flowering: 1 }, avoid: [], concepts: ["productive", "mixedOrchard", "biodiversity", "natural"] }),
  P("community", "productive", "Community garden or urban farm", "باغ اجتماعی یا کشاورزی شهری",
    "Shared plots on a grid of paths, a shaded gathering area and fruit trees on the edges.",
    "قطعه‌های مشترک روی شبکهٔ مسیرها، فضای تجمع سایه‌دار و درختان میوه در لبه‌ها.",
    { open: 0.12, openKind: "plaza", paths: "cross", pathWidthM: 1.5, edgeClearM: 0.5, seating: true, cover: 0.2, prefer: { fruit: 2 }, avoid: ["toxic"], concepts: ["productive", "geometric", "mixedOrchard"] }),

  // Special-purpose
  P("playground", "special", "Children's playground", "زمین بازی کودکان",
    "A large open play area in the centre, ringed by shade trees so parents can sit and watch; no thorns, toxic plants or falling fruit.",
    "فضای بازی بزرگ و باز در مرکز، با حلقه‌ای از درختان سایه‌دار تا والدین بنشینند و ببینند؛ بدون خار، گیاه سمی یا میوهٔ ریزان.",
    { open: 0.5, openKind: "play", paths: "loop", pathWidthM: 2, edgeClearM: 0.5, seating: true, cover: 0.3, prefer: { shade: 2 }, avoid: ["thorny", "toxic", "fruitDrop", "allergenic"], concepts: ["shade", "walking", "natural"] }),
  P("sports", "special", "Sports or recreation facility", "مجموعهٔ ورزشی یا تفریحی",
    "Fields kept open in the middle, windbreaks and spectator shade around them.",
    "زمین‌ها در میانه باز می‌مانند، بادشکن و سایه برای تماشاگران در اطراف.",
    { open: 0.55, openKind: "sport", paths: "loop", pathWidthM: 2.5, edgeClearM: 0, seating: true, cover: 0.25, prefer: { shade: 1, evergreen: 1, screen: 1 }, avoid: ["fruitDrop", "thorny"], concepts: ["shade", "geometric", "walking"] }),
  P("trail", "special", "Walking or cycling trail", "مسیر پیاده‌روی یا دوچرخه",
    "A winding path lined with shade trees, opening onto viewpoints and resting spots.",
    "مسیری پیچان با ردیف درختان سایه‌دار که به چشم‌اندازها و جای استراحت باز می‌شود.",
    { open: 0, openKind: "none", paths: "meander", pathWidthM: 3, edgeClearM: 0.5, seating: true, cover: 0.35, prefer: { shade: 1.5, native: 1 }, avoid: ["thorny", "fruitDrop"], concepts: ["walking", "natural", "shade"] }),
  P("cemetery", "special", "Cemetery or memorial garden", "آرامستان یا باغ یادبود",
    "Quiet, dignified evergreens such as cypress in formal rows, calm paths and benches.",
    "همیشه‌سبزهای آرام و باوقار مانند سرو در ردیف‌های رسمی، مسیرهای آرام و نیمکت.",
    { open: 0.15, openKind: "lawn", paths: "cross", pathWidthM: 2, edgeClearM: 0.5, seating: true, cover: 0.3, prefer: { evergreen: 2, native: 1 }, avoid: ["fruitDrop", "aggressiveRoots"], concepts: ["geometric", "walking", "natural"] }),
  P("heritage", "special", "Around a cultural or historic landmark", "پیرامون بنای فرهنگی یا تاریخی",
    "Low planting that frames views of the monument, traditional Persian-garden trees on the axes.",
    "کاشت کوتاه که دید بنا را قاب می‌گیرد، درختان سنتی باغ ایرانی روی محورها.",
    { open: 0.35, openKind: "plaza", paths: "axis", pathWidthM: 3, edgeClearM: 1, seating: true, cover: 0.2, prefer: { native: 1.5, evergreen: 1 }, avoid: ["tall", "aggressiveRoots"], concepts: ["geometric", "decorative", "walking"] }),
  P("riverbank", "special", "Riverbank, canal or waterway", "کرانهٔ رود، کانال یا آبراه",
    "Moisture-loving native trees to hold the bank, a riparian strip left natural, and a path set back from the water.",
    "درختان بومی رطوبت‌دوست برای نگه‌داشتن کرانه، نوار طبیعی کنار آب و مسیری با فاصله از آب.",
    { open: 0, openKind: "none", paths: "meander", pathWidthM: 2.5, edgeClearM: 0, seating: true, cover: 0.5, prefer: { native: 2 }, avoid: [], concepts: ["biodiversity", "natural", "walking"] }),
  P("rail", "special", "Road, railway or transport infrastructure", "پیرامون جاده، راه‌آهن یا تأسیسات حمل‌ونقل",
    "Noise and dust screens of evergreens and shrubs, kept a safe distance from tracks and signals.",
    "پرده‌های همیشه‌سبز و درختچه برای صدا و گرد و غبار، با فاصلهٔ ایمن از ریل و علائم.",
    { ...roadside, edgeClearM: 5, prefer: { evergreen: 2, lowWater: 1.5, screen: 2 } }),
];

export const purposeById = new Map(PURPOSES.map((p) => [p.id, p]));
export const getPurpose = (id: string | undefined) => purposeById.get(id ?? "") ?? purposeById.get("residential")!;

const STOP = new Set(["the", "and", "for", "with", "around", "near", "next", "our", "my", "this", "that", "land", "garden", "area", "برای", "اطراف", "کنار", "زمین", "باغ", "یک", "این"]);

/** Best matching purpose for free text, by word overlap with names and strategies in both languages. */
export function matchPurpose(text: string): Purpose {
  const words = text
    .toLowerCase()
    .split(/[\s,.;:!?،؛()]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
  if (!words.length) return getPurpose("residential");
  let best = getPurpose("residential");
  let bestScore = 0;
  for (const p of PURPOSES) {
    const hay = `${p.name.en} ${p.name.fa} ${p.strategy.en} ${p.strategy.fa}`.toLowerCase();
    const nameHay = `${p.name.en} ${p.name.fa}`.toLowerCase();
    const score = words.reduce((s, w) => s + (nameHay.includes(w) ? 3 : hay.includes(w) ? 1 : 0), 0);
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

export function rankConcepts(purpose: Purpose, priorities: string[] = []): ConceptRank[] {
  const weights = priorities.map((_, i) => Math.max(1, 3 - i * 0.5));
  const maxP = weights.reduce((a, b) => a + b, 0) * 3 || 1;
  const list = CONCEPTS.map((id) => {
    const order = purpose.profile.concepts.indexOf(id);
    const fit = order < 0 ? 0.15 : 1 - order * 0.18;
    const p = priorities.reduce((s, pr, i) => s + (CONCEPT_PRIORITY[id][pr as PriorityId] ?? 0) * weights[i], 0) / maxP;
    return { id, score: Math.round(100 * (priorities.length ? 0.6 * fit + 0.4 * p : fit)), recommended: false };
  }).sort((a, b) => b.score - a.score);
  list[0].recommended = true;
  return list;
}

/** Goals used by species scoring, derived from the purpose. */
export function goalsFor(purpose: Purpose): ("agriculture" | "greenery" | "air" | "water")[] {
  const g: ("agriculture" | "greenery" | "air" | "water")[] = ["greenery"];
  if (purpose.group === "productive" || (purpose.profile.prefer.fruit ?? 0) >= 1) g.push("agriculture");
  if ((purpose.profile.prefer.evergreen ?? 0) >= 1 || (purpose.profile.prefer.screen ?? 0) >= 1) g.push("air");
  if ((purpose.profile.prefer.lowWater ?? 0) >= 1) g.push("water");
  return g;
}
