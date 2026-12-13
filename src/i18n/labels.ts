import type { Lang } from "./locales";

const en = {
  form: { tree: "Tree", shrub: "Shrub", groundcover: "Groundcover" },
  forms: { tree: "Trees", shrub: "Shrubs", groundcover: "Groundcovers" },
  leafHabit: { deciduous: "Deciduous", evergreen: "Evergreen" },
  status: { native: "Native", heritage: "Native or ancient cultivation", naturalized: "Long naturalised" },
  growthRate: { slow: "Slow", medium: "Moderate", fast: "Fast" },
  waterNeed: { very_low: "Very low", low: "Low", medium: "Moderate", high: "High" },
  tolerance: { low: "Low", medium: "Moderate", high: "High" },
  texture: { sandy: "Sandy", loamy: "Loamy", clayey: "Clayey", rocky: "Rocky" },
  confidence: { high: "High", medium: "Medium", low: "Low" },
  wucols: "of reference evapotranspiration (WUCOLS)",
  unverified: "Not yet field-verified",
};

const fa: typeof en = {
  form: { tree: "درخت", shrub: "درختچه", groundcover: "پوشش زمینی" },
  forms: { tree: "درختان", shrub: "درختچه‌ها", groundcover: "پوشش‌های زمینی" },
  leafHabit: { deciduous: "خزان‌کننده", evergreen: "همیشه‌سبز" },
  status: { native: "بومی", heritage: "بومی یا کشت کهن", naturalized: "از دیرباز خودرو" },
  growthRate: { slow: "کند", medium: "متوسط", fast: "تند" },
  waterNeed: { very_low: "بسیار کم", low: "کم", medium: "متوسط", high: "زیاد" },
  tolerance: { low: "کم", medium: "متوسط", high: "زیاد" },
  texture: { sandy: "شنی", loamy: "لومی", clayey: "رسی", rocky: "سنگلاخی" },
  confidence: { high: "زیاد", medium: "متوسط", low: "کم" },
  wucols: "از تبخیر-تعرق مرجع (WUCOLS)",
  unverified: "هنوز در میدان راستی‌آزمایی نشده",
};

export const labels = { en, fa };
export const getLabels = (lang: Lang) => labels[lang];
