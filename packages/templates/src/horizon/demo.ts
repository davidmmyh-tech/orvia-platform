import { demoContact, demoPictureId, egp, type TemplateDemo } from "../kit/demo.ts";
import type { Localized } from "../kit/localized.ts";

const t = (en: string, ar: string): Localized => ({ en, ar });

/**
 * Horizon's sample store (docs/features/sites/demo.md): a small perfumery whose four scents are
 * the hours of a night in the Western Desert, a collection with a story to scroll through, which
 * is what Horizon's pages are for. Made up: no such business. Every picture is drawn from numbers
 * by our own script (`scripts/horizon-pictures.mjs`).
 */
export const horizonDemo: TemplateDemo = {
  facts: {
    name: "Layl Perfumery",
    offer: "Perfumes and oils made in small batches in Siwa, each one an hour of a desert night.",
    logo: { main: demoPictureId("logo"), dark: null },
    colors: { main: "#C9A46A", accent: "#7FA8D8", background: null, text: null },
    fonts: { heading: "Readex Pro", body: "IBM Plex Sans Arabic" },
    // Written as text, never as links: the sample store leads nobody to a real account.
    channels: [
      { channel: "email", handle: "hello@layl.example" },
      { channel: "instagram", handle: "@layl.perfumery" },
    ],
    country: "EG",
    languages: ["en", "ar"],
    defaultLanguage: "en",
    contact: demoContact({ phone: "+201000000003", email: "hello@layl.example", governorate: "MTR", area: "367", street: "3 Sample Road", landmark: "By the palm grove" }),
  },
  settings: {
    site: {
      announcement: { show: true, text: t("A sample store: look around, nothing here is sold.", "ده متجر تجريبي: اتفرج براحتك، مفيش حاجة هنا للبيع.") },
      policies: {
        returns: t("A sealed bottle can be returned within 14 days of delivery.", "الإزازة المقفولة تقدر ترجّعها خلال 14 يوم من الاستلام."),
        shipping: t("Wrapped by hand and delivered across Egypt in 2 to 5 working days.", "بنغلّفها بإيدينا ونوصّلها لكل مصر في 2 لـ 5 أيام شغل."),
        privacy: t("This sample store keeps nothing about you.", "المتجر التجريبي ده مش بيحتفظ بأي حاجة عنك."),
        terms: t("Prices and products here are samples to show the template.", "الأسعار والمنتجات هنا أمثلة عشان نوريك شكل القالب."),
      },
    },
    home: {
      hero: {
        title: t("Layl", "ليل"),
        text: t("Four perfumes, four hours of a night in the desert. Distilled in Siwa, in small batches.", "4 بارفانات، 4 ساعات من ليلة في الصحرا. بنقطّرهم في سيوة، كميات صغيرة."),
        picture: demoPictureId("hero-sky"),
        rise: demoPictureId("hero-moon"),
        front: demoPictureId("hero-dunes"),
        mark: t("Siwa Oasis · since 2019", "واحة سيوة · من 2019"),
      },
      products: { title: t("One night, four scents", "ليلة واحدة، 4 ريحات") },
      route: {
        figure: { value: t("560 km", "560 كم"), label: t("from our still in Siwa to Cairo", "من التقطير في سيوة لحد القاهرة") },
        steps: [
          { title: t("Picked at dawn", "بنقطف مع الفجر"), text: t("Roses and orange blossom are picked in the oasis before the sun is high.", "الورد وزهر البرتقال بيتقطفوا في الواحة قبل الشمس ما تعلى.") },
          { title: t("Distilled slowly", "بنقطّر على مهلنا"), text: t("In copper, over a low fire, a few litres at a time.", "في نحاس، على نار هادية، كام لتر في المرة.") },
          { title: t("Rested for a month", "بيرتاح شهر"), text: t("Each blend rests in the dark before it is bottled.", "كل خلطة بترتاح في الضلمة قبل ما تتعبّى.") },
          { title: t("Wrapped by hand", "بنغلّفها بإيدينا"), text: t("Each bottle is wrapped in cloth and sent to your door.", "كل إزازة بتتلف في قماش وتتبعت لحد بابك.") },
        ],
      },
      closing: {
        title: t("Not sure which hour is yours?", "مش عارف أنهي ساعة بتاعتك؟"),
        text: t("Start with the four, in small bottles, and find it.", "ابدأ بالأربعة في إزايز صغيرة، ولاقيها."),
      },
    },
    about: {
      text: t(
        "Layl began with one still in a garden in Siwa. We grow and pick what we can in the oasis, and distil it slowly, a few litres at a time.\n\nEach of our perfumes is one hour of a night in the desert, from the warm dusk to the first light.",
        "ليل بدأ بجهاز تقطير واحد في جنينة في سيوة. بنزرع ونقطف اللي نقدر عليه في الواحة، ونقطّره على مهلنا، كام لتر في المرة.\n\nكل بارفان عندنا ساعة من ليلة في الصحرا، من المغرب الدافي لحد أول النور.",
      ),
      picture: demoPictureId("about"),
      values: [
        { title: t("Small batches", "كميات صغيرة"), text: t("We make little, and make it again when it is gone.", "بنعمل شوية، ونعمل تاني لما يخلص.") },
        { title: t("From the oasis", "من الواحة"), text: t("What we can grow ourselves, we grow in Siwa.", "اللي نقدر نزرعه بنفسنا، بنزرعه في سيوة.") },
        { title: t("Slow by choice", "على مهلنا"), text: t("Every blend rests a month before it is bottled.", "كل خلطة بترتاح شهر قبل ما تتعبّى.") },
      ],
    },
  },
  categories: [
    { slug: "perfumes", name: t("Perfumes", "بارفانات") },
    { slug: "oils", name: t("Perfume oils", "زيوت عطرية") },
    { slug: "sets", name: t("Sets", "أطقم") },
  ],
  filters: [{ name: t("Scent family", "عيلة الريحة"), choices: [t("Amber", "عنبر"), t("Woody", "خشبي"), t("Fresh", "منعش"), t("Floral", "ورد")] }],
  products: [
    {
      slug: "dusk",
      picture: "bottle-dusk",
      title: t("Dusk", "المغرب"),
      description: t("Warm amber, labdanum and a little saffron: the sand at the end of the day.", "عنبر دافي ولادن وشوية زعفران: الرملة في آخر النهار."),
      category: "perfumes",
      specs: [0],
      price: egp(1850),
      compareAt: null,
      available: true,
      age: 3,
      option: { name: t("Size", "الحجم"), values: [{ label: t("50 ml", "50 مل"), extra: 0 }, { label: t("100 ml", "100 مل"), extra: egp(900) }] },
    },
    { slug: "midnight", picture: "bottle-midnight", title: t("Midnight", "نص الليل"), description: t("Oud, smoke and dates: deep and quiet, for the cold hours.", "عود ودخان وبلح: عميق وهادي، للساعات الباردة."), category: "perfumes", specs: [1], price: egp(2400), compareAt: null, available: true, age: 6 },
    { slug: "fajr", picture: "bottle-fajr", title: t("Fajr", "الفجر"), description: t("Mint, lime and a cool green note: the first blue of the morning.", "نعناع وليمون ونوتة خضرا ساقعة: أول زُرقة الصبح."), category: "perfumes", specs: [2], price: egp(1650), compareAt: null, available: true, age: 10 },
    { slug: "sunrise", picture: "bottle-sunrise", title: t("Sunrise", "الشروق"), description: t("Rose and orange blossom from the oasis, picked at dawn.", "ورد وزهر برتقال من الواحة، مقطوفين مع الفجر."), category: "perfumes", specs: [3], price: egp(1750), compareAt: egp(1950), available: true, age: 1 },
    { slug: "desert-rose-oil", picture: "oil-rose", title: t("Desert rose oil", "زيت ورد الصحرا"), description: t("Our rose, in oil, to wear close to the skin. 12 ml.", "الورد بتاعنا، في زيت، تحطّه على جلدك. 12 مل."), category: "oils", specs: [3], price: egp(950), compareAt: null, available: true, age: 14 },
    { slug: "amber-oil", picture: "oil-amber", title: t("Amber oil", "زيت العنبر"), description: t("Dusk's amber, richer and slower, in oil. 12 ml.", "عنبر المغرب، أتقل وأهدى، في زيت. 12 مل."), category: "oils", specs: [0], price: egp(900), compareAt: null, available: false, age: 20 },
    { slug: "the-four-hours", picture: "set-four", title: t("The four hours", "الأربع ساعات"), description: t("The four perfumes in 10 ml bottles, to find your own hour.", "الأربع بارفانات في إزايز 10 مل، عشان تلاقي ساعتك."), category: "sets", specs: [1], price: egp(1200), compareAt: egp(1400), available: true, age: 2 },
  ],
  pictures: {
    logo: { kind: "logo", alt: t("Layl Perfumery's logo", "شعار ليل للبارفان") },
    "hero-sky": { kind: "wide", alt: t("A night sky over the desert", "سما بالليل فوق الصحرا") },
    "hero-moon": { kind: "wide", alt: t("The moon rising", "القمر وهو طالع") },
    "hero-dunes": { kind: "wide", alt: t("Dunes and an acacia in the foreground", "كثبان وشجرة سنط قدام") },
    about: { kind: "wide", alt: t("The oasis at the edge of the dunes at first light", "الواحة على طرف الكثبان مع أول النور") },
    "bottle-dusk": { kind: "square", alt: t("A bottle of Dusk, amber", "إزازة المغرب، لونها عنبري") },
    "bottle-midnight": { kind: "square", alt: t("A bottle of Midnight, dark", "إزازة نص الليل، غامقة") },
    "bottle-fajr": { kind: "square", alt: t("A bottle of Fajr, pale green", "إزازة الفجر، أخضر فاتح") },
    "bottle-sunrise": { kind: "square", alt: t("A bottle of Sunrise, rose", "إزازة الشروق، لون الورد") },
    "oil-rose": { kind: "square", alt: t("A small bottle of rose oil", "إزازة صغيرة زيت ورد") },
    "oil-amber": { kind: "square", alt: t("A small bottle of amber oil", "إزازة صغيرة زيت عنبر") },
    "set-four": { kind: "square", alt: t("Four small bottles side by side", "4 إزايز صغيرة جنب بعض") },
  },
  cart: [
    { product: 0, quantity: 1, value: 0 },
    { product: 6, quantity: 1 },
  ],
  delivery: { name: t("Delivery across Egypt", "توصيل لكل مصر"), cost: egp(60), freeOver: egp(2500), time: t("2 to 5 working days", "من 2 لـ 5 أيام شغل") },
};
