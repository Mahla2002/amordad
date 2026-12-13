const en = {
  items: [
    {
      title: "Climate zones",
      text: "Iran is divided into seven zones that follow its phytogeographic regions (Hyrcanian, Zagros, Irano-Turanian, Saharo-Sindian and Khalijo-Omanian; Zohary 1973, Sagheb-Talebi et al. 2014) and the Köppen-Geiger classes of Beck et al. (2023). A site is assigned the zone of its nearest reference place; the Köppen class is computed separately from the site's own climate data.",
    },
    {
      title: "Site assessment",
      text: "Daily temperature, rainfall and FAO-56 reference evapotranspiration for the last five full years come from the Open-Meteo archive (ERA5 reanalysis) and are averaged into a typical year. Soil texture, pH and the most likely WRB soil group come from ISRIC SoilGrids 2.0 at 250 m resolution. If a service is unreachable, long-term normals for the nearest zone are used and a warning is shown.",
    },
    {
      title: "Recommendations",
      text: "Each species is checked against hard limits: cold hardiness against the lowest temperature on record, heat tolerance against summer highs, salinity, wind, soil depth and soil pH. Species failing a limit are excluded. The rest are scored for water need (WUCOLS classes), native status in the site's zone, soil texture and the chosen goals. All rules and reasons are shown with each result.",
    },
    {
      title: "Placement and watering",
      text: "Trees are placed first on the south and west of the site, where shade blocks the strongest sun, spaced so that mature crowns do not crowd each other or existing trees. Monthly water need is reference evapotranspiration × plant factor × canopy area, minus 70% of rainfall (FAO-56 and WUCOLS). The lawn comparison uses a plant factor of 0.8 over the whole area.",
    },
    {
      title: "Growth over time",
      text: "Height and crown width follow the Chapman-Richards growth curve, with a rate set by each species' growth class. Existing trees are placed on the curve from their measured height. The low and high scenarios vary the growth rate by ±30% and the mature size by −15%, standing in for site quality and care.",
    },
    {
      title: "Air quality and carbon",
      text: "Pollution removal (O₃, PM10, NO₂, SO₂, CO) uses 10.8 g per m² of canopy per year, the median of 55 US cities, with their range of 6.2–23.1 g (Nowak et al. 2006). Deciduous canopy counts for about 60% of the year. Carbon uptake uses 0.28 kg C per m² of tree cover per year (Nowak et al. 2013). These are removal estimates, not measured changes in local air quality.",
    },
    {
      title: "Orchard yields",
      text: "Yields are given only for five well-studied crops, using published Iranian averages: pistachio 1.76 t/ha (88 orchards), pomegranate about 14 t/ha (1.34 Mt from 96,000 ha), almond 2.2–2.3 t/ha (FAOSTAT 2018–2024), rainfed fig 0.74 t/ha (Estahban) and barberry 1.16 t/ha (Ministry of Agriculture statistics). Each tree is assigned an orchard area of one crown width squared, and a bearing curve rises from first bearing to full production.",
    },
  ],
  limitations: [
    "Species attributes are compiled from floras and horticultural references and have not yet been checked in the field or by a botanist.",
    "Growth rates for most Iranian species are not published; curves use growth classes and should be read as ranges.",
    "Pollution and carbon rates come from US cities; Iranian cities with higher pollution may see higher removal per m².",
    "Low and high yield bounds are our judgement around the published averages; frost-loss years are not included.",
    "Zone boundaries are gradual in nature; a site near a boundary may share traits with both zones.",
  ],
};

const fa: typeof en = {
  items: [
    {
      title: "پهنه‌های اقلیمی",
      text: "ایران به هفت پهنه تقسیم شده که با نواحی رویشی آن (هیرکانی، زاگرسی، ایرانی-تورانی، صحرا-سندی و خلیج-عمانی؛ زوهری 1973، ثاقب‌طالبی و همکاران 2014) و رده‌های کوپن-گایگر بک و همکاران (2023) همخوان است. پهنهٔ هر زمین بر پایهٔ نزدیک‌ترین مکان شاخص تعیین می‌شود و ردهٔ کوپن جداگانه از دادهٔ اقلیمی خود زمین محاسبه می‌شود.",
    },
    {
      title: "ارزیابی زمین",
      text: "دما، بارش و تبخیر-تعرق مرجع (FAO-56) روزانهٔ پنج سال کامل اخیر از آرشیو Open-Meteo (بازتحلیل ERA5) گرفته و به یک سال نمونه میانگین‌گیری می‌شود. بافت خاک، pH و محتمل‌ترین گروه خاک WRB از SoilGrids 2.0 مؤسسهٔ ISRIC با تفکیک ۲۵۰ متر به دست می‌آید. اگر سرویسی در دسترس نباشد، میانگین‌های بلندمدت نزدیک‌ترین پهنه به کار می‌رود و هشدار نمایش داده می‌شود.",
    },
    {
      title: "پیشنهادها",
      text: "هر گونه با محدودیت‌های قطعی سنجیده می‌شود: تحمل سرما در برابر کمترین دمای ثبت‌شده، تحمل گرما در برابر بیشینهٔ تابستان، شوری، باد، عمق خاک و pH خاک. گونه‌هایی که از یکی از این محدودیت‌ها رد شوند کنار گذاشته می‌شوند. بقیه بر پایهٔ نیاز آبی (رده‌های WUCOLS)، بومی بودن در پهنهٔ زمین، بافت خاک و اهداف انتخاب‌شده امتیاز می‌گیرند. همهٔ قواعد و دلیل‌ها کنار هر نتیجه نمایش داده می‌شود.",
    },
    {
      title: "چیدمان و آبیاری",
      text: "درختان نخست در جنوب و غرب زمین، جایی که سایه جلوی شدیدترین آفتاب را می‌گیرد، کاشته می‌شوند و فاصلهٔ آن‌ها چنان است که تاج‌های بالغ با یکدیگر و با درختان موجود تداخل نکنند. نیاز آبی ماهانه برابر است با تبخیر-تعرق مرجع × ضریب گیاهی × مساحت تاج، منهای ۷۰٪ بارش (FAO-56 و WUCOLS). مقایسه با چمن، ضریب ۰٫۸ را برای کل مساحت به کار می‌برد.",
    },
    {
      title: "رشد در گذر زمان",
      text: "ارتفاع و پهنای تاج از منحنی رشد چپمن-ریچاردز پیروی می‌کند و نرخ آن از ردهٔ رشد هر گونه تعیین می‌شود. درختان موجود بر پایهٔ ارتفاع اندازه‌گیری‌شده روی منحنی قرار می‌گیرند. سناریوهای کم و زیاد نرخ رشد را ±۳۰٪ و اندازهٔ بلوغ را −۱۵٪ تغییر می‌دهند تا کیفیت زمین و مراقبت را بازتاب دهند.",
    },
    {
      title: "کیفیت هوا و کربن",
      text: "جذب آلاینده‌ها (ازن، PM10، دی‌اکسید نیتروژن، دی‌اکسید گوگرد، مونوکسید کربن) با ۱۰٫۸ گرم به ازای هر مترمربع تاج در سال، میانهٔ ۵۵ شهر آمریکا، و بازهٔ ۶٫۲ تا ۲۳٫۱ گرم آن‌ها محاسبه می‌شود (نواک و همکاران 2006). تاج خزان‌کننده حدود ۶۰٪ سال به حساب می‌آید. جذب کربن ۰٫۲۸ کیلوگرم کربن به ازای هر مترمربع پوشش درختی در سال است (نواک و همکاران 2013). این‌ها برآورد جذب‌اند، نه تغییر اندازه‌گیری‌شدهٔ کیفیت هوای محلی.",
    },
    {
      title: "عملکرد باغ",
      text: "عملکرد تنها برای پنج محصول خوب‌مطالعه‌شده و با میانگین‌های منتشرشدهٔ ایران ارائه می‌شود: پسته ۱٫۷۶ تن در هکتار (۸۸ باغ)، انار حدود ۱۴ تن در هکتار (۱٫۳۴ میلیون تن از ۹۶ هزار هکتار)، بادام ۲٫۲ تا ۲٫۳ تن در هکتار (FAOSTAT ۲۰۱۸ تا ۲۰۲۴)، انجیر دیم ۰٫۷۴ تن در هکتار (استهبان) و زرشک ۱٫۱۶ تن در هکتار (آمارنامهٔ وزارت جهاد کشاورزی). به هر درخت مساحتی برابر مجذور پهنای تاج داده می‌شود و منحنی باردهی از نخستین باردهی تا تولید کامل بالا می‌رود.",
    },
  ],
  limitations: [
    "ویژگی‌های گونه‌ها از فلورها و منابع باغبانی گردآوری شده و هنوز در میدان یا توسط گیاه‌شناس بررسی نشده است.",
    "نرخ رشد بیشتر گونه‌های ایرانی منتشر نشده است؛ منحنی‌ها بر پایهٔ ردهٔ رشد هستند و باید به صورت بازه خوانده شوند.",
    "نرخ جذب آلاینده و کربن از شهرهای آمریکا گرفته شده است؛ در شهرهای ایران با آلودگی بیشتر، جذب به ازای هر مترمربع ممکن است بیشتر باشد.",
    "کران‌های کم و زیاد عملکرد، داوری ما پیرامون میانگین‌های منتشرشده است و سال‌های سرمازده را دربر نمی‌گیرد.",
    "مرز پهنه‌ها در طبیعت تدریجی است؛ زمینی نزدیک مرز ممکن است ویژگی‌های هر دو پهنه را داشته باشد.",
  ],
};

export const methods = { en, fa };
