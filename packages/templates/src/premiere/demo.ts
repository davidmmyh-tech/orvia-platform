import { demoContact, demoPictureId, egp, type TemplateDemo } from "../kit/demo.ts";
import type { Localized } from "../kit/localized.ts";

const t = (en: string, ar: string): Localized => ({ en, ar });

/**
 * Premiere's sample store (docs/features/sites/demo.md): a workshop that makes one brass lantern,
 * whose film comes apart, closes and lights as the page scrolls. Made up: no such business and no
 * such lantern. Its film was made the way a store's is: from pictures of the product, by key
 * moments (`demo-pictures/SOURCES.md`).
 */
export const premiereDemo: TemplateDemo = {
  facts: {
    name: "Fanous House",
    offer: "One brass table lantern, pierced by hand, that fills a room with stars.",
    logo: { main: demoPictureId("logo"), dark: null },
    colors: { main: "#6B2F4B", accent: "#D9A441", background: null, text: null },
    fonts: { heading: "El Messiri", body: "IBM Plex Sans Arabic" },
    // Written as text, never as links: the sample store leads nobody to a real account.
    channels: [
      { channel: "email", handle: "hello@fanous.example" },
      { channel: "instagram", handle: "@fanous.house" },
    ],
    country: "EG",
    languages: ["en", "ar"],
    defaultLanguage: "en",
    contact: demoContact({ phone: "+201000000004", email: "hello@fanous.example", governorate: "CAI", area: "4", street: "9 Sample Lane", landmark: "The brass workshop" }),
  },
  settings: {
    site: {
      announcement: { show: true, text: t("A sample store: look around, nothing here is sold.", "ده متجر تجريبي: اتفرج براحتك، مفيش حاجة هنا للبيع.") },
      policies: {
        returns: t("A lantern that arrives damaged is replaced at no cost.", "لو الفانوس وصل فيه مشكلة بنبدّله من غير أي تكلفة."),
        shipping: t("Packed in its own box and delivered across Egypt.", "بنغلّفه في علبته ونوصّله لكل مصر."),
        privacy: t("This sample store keeps nothing about you.", "المتجر التجريبي ده مش بيحتفظ بأي حاجة عنك."),
        terms: t("Prices and products here are samples to show the template.", "الأسعار والمنتجات هنا أمثلة عشان نوريك شكل القالب."),
      },
    },
    home: {
      hero: {
        title: t("Noor lantern", "فانوس نور"),
        text: t("Pierced brass that fills a room with stars.", "نحاس متخرّم بالإيد، بيملا الأوضة نجوم."),
        picture: demoPictureId("lit-wide"),
      },
      film: {
        video: demoPictureId("film"),
        phone: demoPictureId("film-tall"),
        beats: [
          { title: t("Cut one star at a time", "نجمة نجمة"), text: t("The sleeve starts as one flat sheet of brass, marked and cut by hand.", "الجسم بيبدأ لوح نحاس واحد، بيتعلّم ويتقص بالإيد.") },
          { title: t("Four parts, no screws", "4 قطع من غير مسامير"), text: t("The cap, the sleeve, the glass and the base lift apart to clean.", "الغطا والجسم والإزاز والقاعدة بيتفكّوا عشان تنضّفهم.") },
          { title: t("Then the light comes on", "وبعدها ينوّر"), text: t("A warm lamp inside throws the pattern onto the walls and the table.", "لمبة دافية جوّاه بترمي النقشة على الحيطان والترابيزة.") },
        ],
      },
      highlights: {
        items: [
          { title: t("32 cm tall", "طوله 32 سم"), text: t("Tall enough for a dining table, light enough for one hand.", "مناسب لترابيزة السفرة، وخفيف تشيله بإيد واحدة.") },
          { title: t("Warm light", "نور دافي"), text: t("It takes any small lamp with a warm colour.", "بياخد أي لمبة صغيرة نورها دافي.") },
          { title: t("Easy to keep", "سهل العناية"), text: t("A dry cloth is enough. The brass darkens a little with the years.", "فوطة ناشفة كفاية. والنحاس بيغمق حاجة بسيطة مع السنين.") },
        ],
      },
      story: {
        text: t(
          "The sleeve starts as a flat sheet. Each star is marked, cut and filed smooth before the sheet is rolled and closed.\n\nThat is why the edges of the light are sharp, and why the pattern reaches the walls.",
          "الجسم بيبدأ لوح مفرود. كل نجمة بتتعلّم وتتقص وتتبرد لحد ما تنعم، وبعدها اللوح بيتلف ويتقفل.\n\nعشان كده حواف النور حادة، والنقشة بتوصل للحيطان.",
        ),
        picture: demoPictureId("lantern-parts"),
      },
      questions: {
        items: [
          { question: t("Does it come with a lamp?", "بييجي معاه لمبة؟"), answer: t("Yes, a small warm one. Any lamp with the same base fits.", "أيوه، لمبة صغيرة دافية. وأي لمبة بنفس القاعدة بتركب.") },
          { question: t("Can it stand outside?", "ينفع يتحط برّه؟"), answer: t("On a dry evening, yes. Bring it in from rain and dew.", "في ليلة ناشفة أيوه. ودخّله من المطر والندى.") },
          { question: t("How do I open it?", "بيتفتح إزاي؟"), answer: t("Lift the cap by its ring, then lift the sleeve off the base.", "ارفع الغطا من الحلقة، وبعدها ارفع الجسم من على القاعدة.") },
        ],
      },
    },
    about: {
      text: t("We are a small workshop that makes one thing well: a brass lantern, cut by hand and made to be opened, cleaned and kept.", "إحنا ورشة صغيرة بتعمل حاجة واحدة كويس: فانوس نحاس، مقصوص بالإيد ومعمول عشان يتفتح ويتنضّف ويعيش."),
      picture: demoPictureId("lit-wide"),
    },
  },
  categories: [{ slug: "lanterns", name: t("Lanterns", "فوانيس") }],
  // What the product states: its page lists them. The store has no filters.
  filters: [
    { name: t("Material", "الخامة"), choices: [t("Brass and glass", "نحاس وإزاز")] },
    { name: t("Height", "الطول"), choices: [t("32 cm", "32 سم")] },
  ],
  products: [
    {
      slug: "noor-lantern",
      picture: "lantern-lit",
      more: ["lantern-closed", "lantern-parts", "lantern-close"],
      title: t("Noor lantern", "فانوس نور"),
      description: t("A table lantern in pierced brass with a clear glass sleeve and a warm lamp. It opens in four parts to clean.", "فانوس ترابيزة من نحاس متخرّم، جوّاه إزاز شفاف ولمبة دافية. بيتفتح 4 قطع عشان يتنضّف."),
      category: "lanterns",
      specs: [0],
      price: egp(1850),
      compareAt: null,
      available: true,
      age: 1,
    },
  ],
  pictures: {
    logo: { kind: "logo", alt: t("Fanous House's logo", "شعار بيت الفانوس") },
    film: { kind: "film", alt: t("The lantern comes apart, closes and lights up", "الفانوس بيتفكّ ويتقفل وينوّر") },
    "film-tall": { kind: "filmTall", alt: t("The lantern comes apart, closes and lights up", "الفانوس بيتفكّ ويتقفل وينوّر") },
    "lit-wide": { kind: "wide", alt: t("The lantern lit, its stars on the stone around it", "الفانوس منوّر ونجومه على الحجر حواليه") },
    "lantern-lit": { kind: "square", alt: t("The lantern lit, its stars on the floor", "الفانوس منوّر ونجومه على الأرض") },
    "lantern-closed": { kind: "square", alt: t("The lantern, closed", "الفانوس مقفول") },
    "lantern-parts": { kind: "square", alt: t("The cap, the sleeve, the glass and the base held apart", "الغطا والجسم والإزاز والقاعدة بعيد عن بعض") },
    "lantern-close": { kind: "square", alt: t("The stars cut in the brass, close", "النجوم المتخرّمة في النحاس من قريب") },
  },
  cart: [{ product: 0, quantity: 1 }],
  delivery: { name: t("Delivery across Egypt", "توصيل لكل مصر"), cost: egp(60), freeOver: null, time: t("In 3 to 5 days", "من 3 لـ 5 أيام") },
};
