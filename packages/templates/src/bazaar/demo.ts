import { type DemoProduct, demoContact, demoPictureId, egp, type TemplateDemo } from "../kit/demo.ts";
import type { Localized } from "../kit/localized.ts";

const t = (en: string, ar: string): Localized => ({ en, ar });

/** What a product is mostly made of: the one filter's choices, by their place. */
const [PLASTIC, METAL, WOOD, FABRIC, LEATHER, PAPER] = [0, 1, 2, 3, 4, 5];

interface Row {
  slug: string;
  title: Localized;
  text: Localized;
  price: number;
  was?: number;
  /** None: food. */
  made?: number;
  out?: true;
  option?: DemoProduct["option"];
}

/** A section's products, in the order they stand on its shelf. */
const shelf = (category: string, rows: Row[]): DemoProduct[] =>
  rows.map((row, at) => ({
    slug: row.slug,
    picture: row.slug,
    title: row.title,
    description: row.text,
    category,
    specs: row.made === undefined ? [] : [row.made],
    price: egp(row.price),
    compareAt: row.was ? egp(row.was) : null,
    available: !row.out,
    age: at * 3 + 1,
    ...(row.option ? { option: row.option } : {}),
  }));

const PRODUCTS: DemoProduct[] = [
  ...shelf("electronics", [
    { slug: "desk-speakers", title: t("Pair of desk speakers", "سماعتين للمكتب"), text: t("Slim, and powered from the laptop itself.", "رفيعين وبيشتغلوا من اللابتوب نفسه."), price: 980, was: 1250, made: PLASTIC },
    { slug: "vinyl-record", title: t("Vinyl record, 12 inch", "أسطوانة فينيل 12 بوصة"), text: t("An evening's music, a side at a time.", "مزيكا لسهرة كاملة، وش بوش."), price: 650, made: PLASTIC },
    { slug: "usb-microphone", title: t("Hand microphone with a cable", "ميكروفون إيد بسلك"), text: t("Plug it in and sing, or record a lesson.", "وصّله وغنّي، أو سجّل درس."), price: 540, made: METAL },
    { slug: "folding-mouse", title: t("Folding wireless mouse", "ماوس لاسلكي بيتطبق"), text: t("Folds in half for the bag.", "بيتطبق نصين ويدخل الشنطة."), price: 720, was: 850, made: PLASTIC },
    { slug: "solar-calculator", title: t("Solar calculator", "آلة حاسبة شمسية"), text: t("Big keys, and no battery to change.", "زرارها كبير ومن غير بطارية تتغيّر."), price: 190, made: PLASTIC },
  ]),
  ...shelf("kitchen", [
    { slug: "cast-iron-pan", title: t("Cast iron pan", "طاسة حديد زهر"), text: t("Heavy, and better every year you use it.", "تقيلة، وكل سنة استعمال بتبقى أحسن."), price: 890, was: 1150, made: METAL, option: { name: t("Size", "المقاس"), values: [{ label: t("24 cm", "24 سم"), extra: 0 }, { label: t("28 cm", "28 سم"), extra: egp(200) }] } },
    { slug: "cupcake-tin", title: t("Baking tin, 12 cupcakes", "صينية 12 كب كيك"), text: t("Lets go of the cake without a fight.", "الكيك بيطلع منها بسهولة."), price: 360, made: METAL },
    { slug: "fine-strainer", title: t("Fine strainer with a handle", "مصفاة سلك ناعمة بإيد"), text: t("For tea, flour and soup.", "للشاي والدقيق والشوربة."), price: 145, made: METAL },
    { slug: "pizza-wheel", title: t("Pizza wheel", "عجلة تقطيع بيتزا"), text: t("One push from edge to edge.", "زقة واحدة من الطرف للطرف."), price: 170, was: 210, made: METAL },
    { slug: "ice-cream-scoop", title: t("Ice cream scoop", "مغرفة آيس كريم"), text: t("Squeeze, and the ball comes out whole.", "اضغط والبولة تطلع كاملة."), price: 230, made: METAL },
  ]),
  ...shelf("home", [
    { slug: "lucky-bamboo", title: t("Lucky bamboo in a blue bowl", "بامبو في وعاء أزرق"), text: t("Asks for water once a week and nothing else.", "محتاج مية مرة في الأسبوع وبس."), price: 280, was: 350, made: METAL },
    { slug: "orange-scissors", title: t("Paper and fabric scissors", "مقص ورق وقماش"), text: t("Sharp to the tip, with room for three fingers.", "حامي لحد السن ومكانه مريح لصوابعك."), price: 165, made: METAL },
    { slug: "tape-dispenser", title: t("Desk tape dispenser", "قاعدة شريط لزق للمكتب"), text: t("Heavy enough to use with one hand.", "تقيلة تستعملها بإيد واحدة."), price: 135, made: PLASTIC },
    { slug: "wooden-clipboard", title: t("Wooden clipboard", "لوح كتابة خشب بمشبك"), text: t("A desk you can carry.", "مكتب تشيله في إيدك."), price: 90, made: WOOD },
    { slug: "tomato-pincushion", title: t("Tomato pincushion", "مخدة دبابيس على شكل طماطماية"), text: t("Keeps the pins where you can find them.", "بتلم الدبابيس في مكان واحد."), price: 85, made: FABRIC },
  ]),
  ...shelf("tools", [
    { slug: "claw-hammer", title: t("Claw hammer", "شاكوش بخلّاعة"), text: t("Drives a nail, and takes it back out.", "بيدق المسمار ويخلعه."), price: 240, made: METAL },
    { slug: "tape-measure", title: t("Tape measure, 5 metres", "متر قياس 5 متر"), text: t("Locks where you stop it.", "بيثبت مكان ما توقفه."), price: 130, was: 175, made: METAL },
    { slug: "hacksaw", title: t("Hacksaw", "منشار حدادي"), text: t("For pipes and metal, with a blade you change.", "للمواسير والمعدن وسلاحه بيتغيّر."), price: 290, made: METAL },
    { slug: "slip-pliers", title: t("Pliers with soft handles", "زرادية بإيد طرية"), text: t("Two widths, one grip.", "فتحتين ومسكة ثابتة."), price: 185, made: METAL },
    { slug: "spirit-level", title: t("Small spirit level", "ميزان مية صغير"), text: t("So the shelf is straight the first time.", "عشان الرف يطلع مظبوط من أول مرة."), price: 110, was: 140, made: PLASTIC },
  ]),
  ...shelf("grooming", [
    { slug: "shaving-set", title: t("Shaving set on a stand", "طقم حلاقة على حامل"), text: t("Razor, brush, and a stand they dry on.", "ماكينة وفرشة وحامل ينشفوا عليه."), price: 950, was: 1200, made: METAL },
    { slug: "shaving-brush", title: t("Shaving brush", "فرشة حلاقة"), text: t("A thick foam in half a minute.", "رغوة تقيلة في نص دقيقة."), price: 320, made: PLASTIC },
    { slug: "safety-razor", title: t("Metal safety razor", "ماكينة حلاقة معدن"), text: t("One blade, and a handle that lasts for years.", "موس واحد وإيد تعيش سنين."), price: 410, made: METAL },
    { slug: "tweezers-trio", title: t("Three tweezers", "3 ملاقيط"), text: t("Straight, slanted and pointed.", "عدل ومايل ومدبب."), price: 95, made: METAL },
  ]),
  ...shelf("kids", [
    { slug: "colouring-pencils", title: t("Colouring pencils, 24", "24 قلم ألوان خشب"), text: t("Soft leads that do not snap at the first drawing.", "سنّها طري ومش بيتكسر من أول رسمة."), price: 160, was: 200, made: WOOD },
    { slug: "yo-yo", title: t("Green yo-yo", "يويو أخضر"), text: t("An afternoon's quiet for the price of an ice cream.", "عصرية هادية بتمن آيس كريم."), price: 60, made: PLASTIC },
    { slug: "spiky-ball", title: t("Soft spiky ball", "كورة شعر طرية"), text: t("Easy to catch and kind to the windows.", "سهلة في المسك ومش بتكسر إزاز."), price: 90, made: PLASTIC },
    { slug: "cardboard-viewer", title: t("Cardboard 3D viewer", "نضارة 3D كرتون"), text: t("Fold it, slide a phone in and look.", "اطويها وحط الموبايل واتفرج."), price: 150, made: PAPER, out: true },
  ]),
  ...shelf("outdoors", [
    { slug: "brown-boots", title: t("Brown ankle boots", "بوت بني برقبة قصيرة"), text: t("Pull them on, no laces.", "بيتلبس على طول من غير رباط."), price: 1650, was: 2100, made: LEATHER, option: { name: t("Size", "المقاس"), values: [{ label: t("42", "42"), extra: 0 }, { label: t("43", "43"), extra: 0 }, { label: t("44", "44"), extra: 0 }] } },
    { slug: "black-belt", title: t("Black belt", "حزام أسود"), text: t("A plain buckle that goes with everything.", "توكة سادة تمشي مع كل حاجة."), price: 340, made: LEATHER },
    { slug: "head-torch", title: t("Head torch", "كشاف راس"), text: t("Both hands free when the light goes out.", "إيديك فاضية لما النور يقطع."), price: 260, made: PLASTIC },
    { slug: "pocket-compass", title: t("Pocket compass", "بوصلة جيب"), text: t("Works where the phone does not.", "بتشتغل في المكان اللي مفيهوش شبكة."), price: 115, made: PLASTIC },
    { slug: "thin-frames", title: t("Thin metal frames", "إطار نضارة معدن رفيع"), text: t("Light enough to forget. Lenses not included.", "خفيف لدرجة إنك تنساه. من غير عدسات."), price: 380, made: METAL },
  ]),
  ...shelf("pantry", [
    { slug: "coffee-beans", title: t("Coffee beans, 250 g", "حبوب قهوة 250 جم"), text: t("A medium roast, for any way you make it.", "تحميص متوسط لأي طريقة بتعملها بيها."), price: 240, was: 290 },
    { slug: "red-apples", title: t("Red apples, 1 kg", "تفاح أحمر 1 كيلو"), text: t("Crisp, and picked by hand.", "مقرمش ومتنقّي بالإيد."), price: 95 },
    { slug: "farm-eggs", title: t("Six farm eggs", "6 بيضات بلدي"), text: t("White and brown, as they come.", "أبيض وأحمر زي ما بييجوا."), price: 48 },
    { slug: "cherry-tomatoes", title: t("Cherry tomatoes, a punnet", "علبة طماطم شيري"), text: t("Sweet enough to eat from the box.", "مسكّرة تتاكل من العلبة."), price: 45 },
    { slug: "lemons", title: t("Lemons, 1 kg", "ليمون أضاليا 1 كيلو"), text: t("Thin skin and plenty of juice.", "قشرته رفيعة وعصيره كتير."), price: 40 },
  ]),
];

/**
 * Bazaar's sample store (docs/features/sites/demo.md): everything for the house in eight
 * sections, enough on the shelves to look like the kind of store the template is for. Made up: no
 * such business, and no product here is anyone's.
 */
export const bazaarDemo: TemplateDemo = {
  facts: {
    name: "Kollo Hena",
    offer: "Everything for the house in one place: electronics, kitchen, tools, toys and the pantry.",
    logo: { main: demoPictureId("logo"), dark: null },
    colors: { main: "#0F4A43", accent: "#FF7A45", background: "#FFFFFF", text: "#17211F" },
    fonts: { heading: "Cairo", body: "Almarai" },
    // Written as text, never as links: the sample store leads nobody to a real account.
    channels: [
      { channel: "email", handle: "hello@kollohena.example" },
      { channel: "instagram", handle: "@kollo.hena" },
    ],
    country: "EG",
    languages: ["en", "ar"],
    defaultLanguage: "en",
    contact: demoContact({ phone: "+201000000005", email: "hello@kollohena.example", governorate: "CAI", area: "49", street: "26 Sample Street", landmark: "Ground floor" }),
  },
  settings: {
    site: {
      announcement: { show: true, text: t("A sample store: look around, nothing here is sold.", "ده متجر تجريبي: اتفرج براحتك، مفيش حاجة هنا للبيع.") },
      policies: {
        returns: t("Return any item within 14 days of delivery, unused and in its box.", "تقدر ترجّع أي منتج خلال 14 يوم من الاستلام، من غير استعمال وفي علبته."),
        shipping: t("We deliver across Egypt in 2 to 5 working days.", "بنوصّل لكل مصر في 2 لـ 5 أيام شغل."),
        privacy: t("This sample store keeps nothing about you.", "المتجر التجريبي ده مش بيحتفظ بأي حاجة عنك."),
        terms: t("Prices and products here are samples to show the template.", "الأسعار والمنتجات هنا أمثلة عشان نوريك شكل القالب."),
      },
    },
    footer: { note: t("Everything for the house, under one roof.", "كل حاجة للبيت تحت سقف واحد.") },
    home: {
      hero: {
        title: t("Whatever the house needs, it’s here", "اللي البيت محتاجه، كله هنا"),
        text: t("Eight sections, one cart: from the frying pan to the kids’ pencils.", "8 أقسام وسلة واحدة: من الطاسة لحد ألوان العيال."),
        picture: demoPictureId("hero"),
      },
      banner: {
        title: t("We try it at home before it goes on the shelf", "بنجرّبه في بيتنا قبل ما نحطه على الرف"),
        text: t("What we would not keep ourselves, we do not sell.", "اللي مش هنحتفظ بيه لنفسنا مش هنبيعه."),
        button: { label: t("How we choose", "بنختار إزاي") },
        picture: demoPictureId("banner"),
      },
    },
    about: {
      title: t("One shop for the whole house", "محل واحد للبيت كله"),
      text: t(
        "Kollo Hena began as a corner shop where the neighbours asked for one more thing every week. We kept adding shelves.\n\nToday there are eight sections, and the rule has not changed: we use a thing at home first, and only then does it get a place.",
        "كله هنا بدأ محل صغير على الناصية، والجيران كل أسبوع يطلبوا حاجة زيادة. وإحنا نزوّد رفوف.\n\nالنهارده بقوا 8 أقسام، والقاعدة زي ما هي: بنستعمل الحاجة في بيتنا الأول، وبعدها تاخد مكانها.",
      ),
      picture: demoPictureId("about"),
      values: [
        { title: t("Tried first", "متجرّبة"), text: t("Nothing is on a shelf that we have not used.", "مفيش حاجة على الرف ما استعملناهاش.") },
        { title: t("Said plainly", "من غير لف"), text: t("If a thing has a flaw, its page says so.", "لو الحاجة فيها عيب، مكتوب في صفحتها.") },
        { title: t("One basket", "سلة واحدة"), text: t("Eight sections, one order, one delivery.", "8 أقسام، أوردر واحد، توصيلة واحدة.") },
      ],
    },
  },
  categories: [
    { slug: "electronics", name: t("Electronics", "إلكترونيات") },
    { slug: "kitchen", name: t("Kitchen", "المطبخ") },
    { slug: "home", name: t("Home and desk", "البيت والمكتب") },
    { slug: "tools", name: t("Tools", "عدد وأدوات") },
    { slug: "grooming", name: t("Grooming", "العناية الشخصية") },
    { slug: "kids", name: t("Kids", "الأطفال") },
    { slug: "outdoors", name: t("Going out", "للخروج") },
    { slug: "pantry", name: t("Pantry", "الخزين") },
  ],
  filters: [{ name: t("Material", "الخامة"), choices: [t("Plastic", "بلاستيك"), t("Metal", "معدن"), t("Wood", "خشب"), t("Fabric", "قماش"), t("Leather", "جلد"), t("Card", "كرتون")] }],
  products: PRODUCTS,
  pictures: {
    logo: { kind: "logo", alt: t("Kollo Hena's logo", "شعار كله هنا") },
    hero: { kind: "wide", alt: t("Boots, a plant in a blue bowl and a box of cherry tomatoes standing together", "بوت وزرعة في وعاء أزرق وعلبة طماطم شيري جنب بعض") },
    banner: { kind: "wide", alt: t("A pan, a cupcake tin, a strainer, a pizza wheel and an ice cream scoop", "طاسة وصينية كب كيك ومصفاة وعجلة بيتزا ومغرفة آيس كريم") },
    about: { kind: "wide", alt: t("Two shelves with a plant, tomatoes, speakers, a brush, eggs and a ball on them", "رفين عليهم زرعة وطماطم وسماعات وفرشة وبيض وكورة") },
    ...Object.fromEntries(PRODUCTS.map((product) => [product.slug, { kind: "square" as const, alt: product.title }])),
  },
  cart: [
    { product: 5, quantity: 1 },
    { product: 24, quantity: 2 },
    { product: 35, quantity: 1 },
  ],
  delivery: { name: t("Delivery across Egypt", "توصيل لكل مصر"), cost: egp(60), freeOver: egp(1500), time: t("2 to 5 working days", "من 2 لـ 5 أيام شغل") },
};
