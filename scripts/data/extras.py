# Seasonal and horticultural details layered on top of species.txt and cultivated.txt.
S = lambda en, fa: dict(en=en, fa=fa)

# Existing species that now have yield data.
CROP_LINKS = {"juglans-regia": "walnut", "morus-alba": "mulberry", "ziziphus-jujuba": "jujube", "phoenix-dactylifera": "date"}

# Crown shape used by the 3D view.
SHAPES = {
 "columnar": ["cupressus-sempervirens"],
 "conical": ["juniperus-polycarpos", "taxus-baccata"],
 "umbrella": ["vachellia-tortilis", "albizia-julibrissin", "prosopis-cineraria", "pistacia-atlantica", "pistacia-khinjuk", "moringa-peregrina"],
 "spreading": ["juglans-regia", "platanus-orientalis", "quercus-castaneifolia", "quercus-brantii", "quercus-libani", "quercus-infectoria", "morus-alba", "ficus-carica", "pterocarya-fraxinifolia", "olea-europaea", "ziziphus-spina-christi", "pistacia-vera", "diospyros-kaki"],
 "weeping": ["salix-alba", "tamarix-aphylla"],
 "palm": ["phoenix-dactylifera"],
 "vase": ["ulmus-minor", "zelkova-carpinifolia", "celtis-caucasica", "prunus-dulcis", "prunus-persica", "prunus-armeniaca"],
 "oval": ["pyrus-communis", "pyrus-glabra", "populus-euphratica", "fraxinus-rotundifolia", "fagus-orientalis", "carpinus-betulus", "alnus-subcordata", "prunus-avium", "acer-velutinum", "cydonia-oblonga", "malus-domestica", "parrotia-persica"],
 "vine": ["vitis-vinifera"],
}

# Months (1 = January) and colours of visible flowers.
BLOSSOM = {
 "prunus-dulcis": ([2,3], "#f8e6ec"), "amygdalus-scoparia": ([3,4], "#f2d6e0"), "amygdalus-lycioides": ([3,4], "#f2d6e0"),
 "prunus-armeniaca": ([3], "#f8e8ea"), "prunus-persica": ([3,4], "#ee9cbc"), "prunus-avium": ([3,4], "#fbf8f2"),
 "prunus-cerasus": ([4], "#fbf8f2"), "prunus-domestica": ([3,4], "#fbf7ef"), "prunus-divaricata": ([2,3], "#fbf7ef"),
 "cerasus-mahaleb": ([4], "#f8f5ec"), "malus-domestica": ([4], "#f6dce4"), "pyrus-communis": ([3,4], "#fbf8f0"),
 "pyrus-glabra": ([4], "#f8f5ec"), "cydonia-oblonga": ([4,5], "#f5d3dc"), "mespilus-germanica": ([5], "#f8f5ec"),
 "crataegus-azarolus": ([4,5], "#f8f5ec"), "cercis-griffithii": ([3,4], "#c2508a"), "albizia-julibrissin": ([6,7], "#f29abf"),
 "punica-granatum": ([5,6], "#e0442b"), "citrus-aurantium": ([3,4], "#fffdf6"), "citrus-sinensis": ([3,4], "#fffdf6"),
 "citrus-reticulata": ([3,4], "#fffdf6"), "citrus-aurantiifolia": ([2,3,4], "#fffdf6"), "citrus-limetta": ([3,4], "#fffdf6"),
 "citrus-limon": ([3,4,5], "#fdf6f8"), "elaeagnus-angustifolia": ([5], "#e8d97a"), "rosa-canina": ([5,6], "#f4c6d0"),
 "rosa-damascena": ([5], "#e27aa0"), "rosa-persica": ([4,5], "#f4cc2e"), "nerium-oleander": ([5,6,7,8,9], "#ef86ad"),
 "vitex-agnus-castus": ([6,7,8], "#8f7fc9"), "tamarix-ramosissima": ([4,5,6], "#e9b0c4"), "tamarix-aphylla": ([6,7,8], "#efd2da"),
 "perovskia-abrotanoides": ([7,8,9], "#8e8fd6"), "salvia-nemorosa": ([5,6], "#6a5acd"), "lavandula-angustifolia": ([6,7], "#9a7fcf"),
 "salvia-rosmarinus": ([1,2,3,4], "#9fb3e6"), "capparis-spinosa": ([5,6], "#fbf4f4"), "berberis-integerrima": ([4,5], "#f2c230"),
 "lonicera-nummulariifolia": ([5], "#f8f2df"), "achillea-millefolium": ([6,7], "#f6f3ea"), "thymus-kotschyanus": ([6], "#c99bd6"),
 "olea-europaea": ([5], "#efe9c8"), "solanum-lycopersicum": ([5,6], "#f2d23a"), "cucumis-sativus": ([5,6], "#f2d23a"),
 "crocus-sativus": ([10,11], "#9b6fd0"), "medicago-sativa": ([5,6,7], "#7a5ab8"), "solanum-tuberosum": ([6], "#f4f1f6"),
 "cornus-mas": ([2,3], "#f0d03a"), "calotropis-procera": ([3,4,5], "#d9c4e6"), "salvadora-persica": ([3], "#e6e8c8"),
 "moringa-peregrina": ([3,4], "#f6e8ec"), "camellia-sinensis": ([10,11], "#fbf8f0"), "hippophae-rhamnoides": ([4], "#c8c88a"),
}

# Months and colours of ripe fruit visible on the plant.
FRUIT = {
 "pistacia-vera": ([8,9], "#d9a09a"), "prunus-dulcis": ([7,8], "#9bb06a"), "punica-granatum": ([9,10,11], "#b3262e"),
 "ficus-carica": ([7,8,9], "#7a5a6e"), "juglans-regia": ([8,9], "#6f8f3e"), "malus-domestica": ([8,9,10], "#c8302c"),
 "pyrus-communis": ([8,9], "#cfc45a"), "prunus-armeniaca": ([6,7], "#f0a030"), "prunus-persica": ([7,8], "#f2a65a"),
 "prunus-avium": ([5,6], "#8e1b2c"), "prunus-cerasus": ([6,7], "#b51f2e"), "prunus-domestica": ([7,8], "#6a2f6e"),
 "cydonia-oblonga": ([10,11], "#e8c540"), "diospyros-kaki": ([10,11,12], "#e8771f"), "olea-europaea": ([10,11], "#4a4a32"),
 "phoenix-dactylifera": ([8,9,10], "#c4702a"), "vitis-vinifera": ([8,9], "#6a3a6e"), "corylus-avellana": ([8,9], "#9a7a4a"),
 "morus-alba": ([5,6], "#efe6d6"), "ziziphus-jujuba": ([9,10], "#9b2d1f"), "berberis-integerrima": ([9,10,11], "#c4162f"),
 "rosa-canina": ([9,10,11], "#c63a1f"), "elaeagnus-angustifolia": ([9,10], "#c9a56a"), "crataegus-azarolus": ([9,10], "#e07b2b"),
 "mespilus-germanica": ([10,11], "#8a6a3a"), "diospyros-lotus": ([10,11], "#5a3a5e"), "citrus-aurantium": ([11,12,1,2,3], "#e8771f"),
 "citrus-sinensis": ([11,12,1,2,3], "#f08a1c"), "citrus-reticulata": ([10,11,12,1], "#f07a12"), "citrus-aurantiifolia": ([8,9,10,11], "#b4c43a"),
 "citrus-limetta": ([10,11,12,1], "#e5d24a"), "citrus-limon": ([10,11,12,1,2,3], "#f0dc3a"), "cornus-mas": ([7,8], "#b0172a"),
 "prunus-divaricata": ([6,7], "#e0c030"), "rhus-coriaria": ([8,9,10], "#8f2a2a"), "pistacia-atlantica": ([8,9], "#a46a7a"),
 "ilex-spinigera": ([11,12,1], "#c0202a"), "taxus-baccata": ([9,10], "#c0202a"), "hippophae-rhamnoides": ([9,10,11], "#f0901a"),
 "ziziphus-spina-christi": ([3,4], "#c8902a"), "solanum-lycopersicum": ([6,7,8,9], "#d8312a"), "solanum-melongena": ([7,8,9], "#3c1f4a"),
 "capsicum-annuum": ([7,8,9], "#3f9a3a"), "cucumis-sativus": ([6,7,8], "#3a7a2a"), "citrullus-lanatus": ([7,8], "#2f6b2f"),
 "cucumis-melo": ([7,8], "#d8c27a"), "lycium-ruthenicum": ([8,9], "#2a1a2a"), "celtis-caucasica": ([9,10], "#4a3a3a"),
 "cerasus-mahaleb": ([6,7], "#3a1a2a"), "pyrus-glabra": ([9,10], "#a8a050"), "prosopis-cineraria": ([5,6], "#b8a060"),
}

# Autumn leaf colour of deciduous plants (default: golden yellow).
AUTUMN = {
 "parrotia-persica": "#b8432f", "acer-monspessulanum": "#d08a2e", "acer-velutinum": "#d4a03a", "rhus-coriaria": "#b83a2a",
 "pistacia-atlantica": "#b5562f", "pistacia-khinjuk": "#b5562f", "pistacia-vera": "#c0703a", "zelkova-carpinifolia": "#c47a35",
 "cercis-griffithii": "#d9b04a", "punica-granatum": "#e0b23a", "quercus-brantii": "#a8743a", "quercus-castaneifolia": "#a0662f",
 "prunus-avium": "#c8452a", "prunus-cerasus": "#c8452a", "diospyros-kaki": "#d86a2a", "pyrus-communis": "#b8392a",
 "pyrus-glabra": "#b8492a", "cydonia-oblonga": "#d8b23a", "juglans-regia": "#c8a84a", "ficus-carica": "#d8c24a",
 "vitis-vinifera": "#b04a3a", "prunus-armeniaca": "#d8902a", "prunus-dulcis": "#c8a43a", "platanus-orientalis": "#b88a3a",
 "fagus-orientalis": "#b8702a", "carpinus-betulus": "#c8a03a", "cornus-mas": "#a8302a", "crataegus-azarolus": "#c0562a",
 "malus-domestica": "#c8a03a", "prunus-persica": "#d0a03a", "berberis-integerrima": "#c0402a",
}

# Planting calendar rule: dormant | spring_autumn | tender | warm_annual | cool_annual | autumn_sown | corm | desert
PLANTING = {
 "tender": ["citrus-aurantium", "citrus-sinensis", "citrus-reticulata", "citrus-aurantiifolia", "citrus-limetta", "citrus-limon",
            "phoenix-dactylifera", "prosopis-cineraria", "ziziphus-spina-christi", "moringa-peregrina", "salvadora-persica",
            "calotropis-procera", "vachellia-tortilis", "vachellia-oerfota", "avicennia-marina", "rhizophora-mucronata"],
 "desert": ["haloxylon-aphyllum", "calligonum-comosum", "nitraria-schoberi", "zygophyllum-eurypterum", "pteropyrum-aucheri",
            "artemisia-sieberi", "tamarix-aphylla", "tamarix-ramosissima", "astragalus-gossypinus", "aeluropus-lagopoides"],
 "warm_annual": ["solanum-lycopersicum", "cucumis-sativus", "solanum-melongena", "capsicum-annuum", "citrullus-lanatus",
                 "cucumis-melo", "ocimum-basilicum", "oryza-sativa"],
 "cool_annual": ["allium-cepa", "solanum-tuberosum", "lactuca-sativa", "spinacia-oleracea", "cicer-arietinum", "medicago-sativa"],
 "autumn_sown": ["triticum-aestivum", "hordeum-vulgare", "allium-sativum"],
 "corm": ["crocus-sativus"],
}

# Months from planting to the end of harvest, for annual crops.
SEASON_MONTHS = {
 "solanum-lycopersicum": 4, "cucumis-sativus": 3, "solanum-melongena": 5, "capsicum-annuum": 5, "citrullus-lanatus": 4,
 "cucumis-melo": 4, "ocimum-basilicum": 3, "oryza-sativa": 5, "allium-cepa": 5, "solanum-tuberosum": 3, "lactuca-sativa": 2,
 "spinacia-oleracea": 3, "cicer-arietinum": 4, "triticum-aestivum": 8, "hordeum-vulgare": 7, "allium-sativum": 8,
}

# Notable cultivars, grafted varieties and rootstocks.
VARIETIES = {
 "pistacia-vera": [S("Akbari, Ahmad-Aghaei, Kalleh-Ghuchi, Fandoghi (Ohadi)","اکبری، احمدآقایی، کله‌قوچی، فندقی (اوحدی)"),
                   S("Rootstock: Badami-Riz-e Zarand or Qazvini seedlings","پایه: بادامی‌ریز زرند یا قزوینی")],
 "punica-granatum": [S("Malas-e Saveh, Rabab-e Neyriz, Shishe-Kab, Yousef-Khani","ملس ساوه، رباب نیریز، شیشه‌کپ، یوسف‌خانی")],
 "prunus-dulcis": [S("Mamaei (late-blooming, escapes frost), Shahrud-12, Rabie","مامایی (دیرگل و در امان از سرما)، شاهرود ۱۲، ربیع"),
                   S("Rootstock: almond seedling or GF677 for calcareous soils","پایه: بادام بذری یا GF677 برای خاک‌های آهکی")],
 "ficus-carica": [S("Sabz (Estahban dried fig), Siah","سبز (انجیر خشک استهبان)، سیاه")],
 "juglans-regia": [S("Grafted: Chandler, Jamal, Damavand, Persia","پیوندی: چندلر، جمال، دماوند، پرشیا"),
                   S("Seedling trees are larger and bear years later","درختان بذری بزرگ‌ترند و سال‌ها دیرتر بار می‌دهند")],
 "malus-domestica": [S("Golab-e Kohanz (early), Shafi-Abadi, Red and Golden Delicious, Fuji","گلاب کهنز (زودرس)، شفیع‌آبادی، رد و گلدن دلیشز، فوجی"),
                     S("Rootstocks: M9 dwarf (about 3 m), MM106 semi-dwarf (4–5 m), seedling (7 m+)","پایه‌ها: M9 پاکوتاه (حدود ۳ متر)، MM106 نیمه‌پاکوتاه (۴ تا ۵ متر)، بذری (بیش از ۷ متر)")],
 "pyrus-communis": [S("Natanzi, Shah-Miveh, Dargazi, Spadona","نطنزی، شاه‌میوه، درگزی، اسپادونا"),
                    S("Rootstock: pear seedling, or quince for smaller trees","پایه: گلابی بذری یا به برای درخت کوچک‌تر")],
 "prunus-armeniaca": [S("Shahrudi, Nasiri, Shekarpareh, Ghermez-e Shahrud","شاهرودی، نصیری، شکرپاره، قرمز شاهرود"),
                      S("Rootstock: apricot seedling or myrobalan plum","پایه: زردآلوی بذری یا آلوچه")],
 "prunus-persica": [S("Anjiri (flat peach), nectarines (shalil), Zafarani","انجیری، شلیل، زعفرانی"),
                    S("Rootstock: GF677 (peach × almond) tolerates lime","پایه: GF677 (هلو × بادام) آهک را تحمل می‌کند")],
 "prunus-avium": [S("Siah-e Mashhad, Takdaneh-ye Mashhad, Zard-e Daneshkadeh","سیاه مشهد، تک‌دانهٔ مشهد، زرد دانشکده"),
                  S("Rootstock: native mahaleb (Cerasus mahaleb)","پایه: محلب بومی")],
 "prunus-cerasus": [S("Majari (Hungarian type), local Mashhad types","مجاری، رقم‌های محلی مشهد"), S("Rootstock: mahaleb","پایه: محلب")],
 "prunus-domestica": [S("Alu-Bokhara, Shams, Santa Rosa (Japanese plum)","آلوبخارا، شمس، سانتارزا (آلوی ژاپنی)"),
                      S("Rootstock: native cherry plum (alucheh)","پایه: آلوچهٔ بومی")],
 "cydonia-oblonga": [S("Isfahan, Torsh, Shirin","اصفهان، ترش، شیرین")],
 "diospyros-kaki": [S("Local astringent types, Fuyu (non-astringent)","رقم‌های گس محلی، فویو (غیرگس)"), S("Rootstock: native date-plum (khormandi)","پایه: خرمندی بومی")],
 "olea-europaea": [S("Zard, Roghani, Mari (Iranian), Koroneiki","زرد، روغنی، ماری (ایرانی)، کرونیکی")],
 "phoenix-dactylifera": [S("Mazafati (Bam), Piarom, Kabkab, Zahedi, Barhi, Estamaran","مضافتی (بم)، پیارم، کبکاب، زاهدی، برحی، استعمران")],
 "vitis-vinifera": [S("Bidaneh Sefid, Asgari, Yaghuti (early), Rasha, Sahebi","بیدانهٔ سفید، عسکری، یاقوتی (زودرس)، رشه، صاحبی")],
 "citrus-sinensis": [S("Thomson Navel, Valencia, Moro (blood orange)","تامسون ناول، والنسیا، مورو (توسرخ)"), S("Rootstock: bitter orange or Citrumelo","پایه: نارنج یا سیتروملو")],
 "citrus-reticulata": [S("Unshiu (satsuma), Page, Clementine, Kinnow","اونشیو، پیج، کلمانتین، کینو"), S("Rootstock: bitter orange","پایه: نارنج")],
 "citrus-aurantium": [S("Used as rootstock for most citrus in Iran","پایهٔ بیشتر مرکبات در ایران")],
 "citrus-aurantiifolia": [S("Mexican-type local limes (Jahromi, Minabi)","لیموهای محلی از تیپ مکزیکی (جهرمی، میناب)")],
 "ziziphus-jujuba": [S("Local Birjand jujube","عناب محلی بیرجند")],
 "rosa-damascena": [S("Kashan (Qamsar) and Azarbaijan ecotypes","اکوتیپ‌های کاشان (قمصر) و آذربایجان")],
 "triticum-aestivum": [S("Chamran-2 (warm south), Sirvan (temperate), Azar-2 (rainfed, cold)","چمران ۲ (جنوب گرم)، سیروان (معتدل)، آذر ۲ (دیم سرد)")],
 "hordeum-vulgare": [S("Nosrat (temperate), Khatam (saline land)","نصرت (معتدل)، خاتم (زمین شور)")],
 "cucumis-melo": [S("Kharbozeh-ye Mashhadi, Garmak, Talebi Garmsar, Ghasri","خربزهٔ مشهدی، گرمک، طالبی گرمسار، قصری")],
 "oryza-sativa": [S("Hashemi, Tarom, Ali-Kazemi (aromatic); Shiroudi (high-yield)","هاشمی، طارم، علی‌کاظمی (معطر)؛ شیرودی (پرمحصول)")],
 "crocus-sativus": [S("Corms of 8 g or more flower in the first year","پیازهای ۸ گرم یا بیشتر از سال نخست گل می‌دهند")],
}

# Plants usually propagated by grafting.
GRAFTED = {"pistacia-vera", "prunus-dulcis", "juglans-regia", "malus-domestica", "pyrus-communis", "prunus-armeniaca", "prunus-persica",
           "prunus-avium", "prunus-cerasus", "prunus-domestica", "diospyros-kaki", "citrus-sinensis", "citrus-reticulata",
           "citrus-limetta", "citrus-limon", "citrus-aurantiifolia"}
