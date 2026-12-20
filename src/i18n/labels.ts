import type { Lang } from "./locales";

const en = {
  form: { tree: "Tree", shrub: "Shrub", groundcover: "Groundcover", crop: "Crop" },
  forms: { tree: "Trees", shrub: "Shrubs", groundcover: "Groundcovers", crop: "Vegetables and crops" },
  leafHabit: { deciduous: "Deciduous", evergreen: "Evergreen", annual: "Annual" },
  status: { native: "Native", heritage: "Native or ancient cultivation", naturalized: "Long naturalised", cultivated: "Cultivated" },
  growthRate: { slow: "Slow", medium: "Moderate", fast: "Fast" },
  waterNeed: { very_low: "Very low", low: "Low", medium: "Moderate", high: "High" },
  tolerance: { low: "Low", medium: "Moderate", high: "High" },
  texture: { sandy: "Sandy", loamy: "Loamy", clayey: "Clayey", rocky: "Rocky" },
  confidence: { high: "High", medium: "Medium", low: "Low" },
  wucols: "of reference evapotranspiration (WUCOLS)",
  unverified: "Not yet field-verified",
  grafted: "Usually grafted",
  varieties: "Varieties and rootstocks",
  months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  monthsLong: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  seasons: { spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter" },
  /** Matching Iranian (solar) months, shown alongside in Persian. */
  monthsAlt: ["", "", "", "", "", "", "", "", "", "", "", ""],
  flowers: "Flowers",
  fruit: "Fruit",
};

const fa: typeof en = {
  form: { tree: "درخت", shrub: "درختچه", groundcover: "پوشش زمینی", crop: "محصول زراعی" },
  forms: { tree: "درختان", shrub: "درختچه‌ها", groundcover: "پوشش‌های زمینی", crop: "سبزی‌ها و محصولات زراعی" },
  leafHabit: { deciduous: "خزان‌کننده", evergreen: "همیشه‌سبز", annual: "یک‌ساله" },
  status: { native: "بومی", heritage: "بومی یا کشت کهن", naturalized: "از دیرباز خودرو", cultivated: "کشت‌شده" },
  growthRate: { slow: "کند", medium: "متوسط", fast: "تند" },
  waterNeed: { very_low: "بسیار کم", low: "کم", medium: "متوسط", high: "زیاد" },
  tolerance: { low: "کم", medium: "متوسط", high: "زیاد" },
  texture: { sandy: "شنی", loamy: "لومی", clayey: "رسی", rocky: "سنگلاخی" },
  confidence: { high: "زیاد", medium: "متوسط", low: "کم" },
  wucols: "از تبخیر-تعرق مرجع (WUCOLS)",
  unverified: "هنوز در میدان راستی‌آزمایی نشده",
  grafted: "معمولاً پیوندی",
  varieties: "رقم‌ها و پایه‌ها",
  months: ["ژانویه", "فوریه", "مارس", "آوریل", "مه", "ژوئن", "ژوئیه", "اوت", "سپتامبر", "اکتبر", "نوامبر", "دسامبر"],
  monthsLong: ["ژانویه", "فوریه", "مارس", "آوریل", "مه", "ژوئن", "ژوئیه", "اوت", "سپتامبر", "اکتبر", "نوامبر", "دسامبر"],
  seasons: { spring: "بهار", summer: "تابستان", autumn: "پاییز", winter: "زمستان" },
  monthsAlt: ["دی–بهمن", "بهمن–اسفند", "اسفند–فروردین", "فروردین–اردیبهشت", "اردیبهشت–خرداد", "خرداد–تیر", "تیر–مرداد", "مرداد–شهریور", "شهریور–مهر", "مهر–آبان", "آبان–آذر", "آذر–دی"],
  flowers: "گل",
  fruit: "میوه",
};

export const labels = { en, fa };
export const getLabels = (lang: Lang) => labels[lang];
