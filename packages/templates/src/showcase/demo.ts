import { demoContact, demoPictureId, egp, type TemplateDemo } from "../kit/demo.ts";
import type { Localized } from "../kit/localized.ts";

const t = (en: string, ar: string): Localized => ({ en, ar });

/**
 * Showcase's sample store (docs/features/sites/demo.md): a pottery that makes one thing, the clay
 * water jug (a qolla), in three finishes, which is what Showcase's one-product pages are for. Made
 * up: no such business. Its model and pictures are drawn from numbers by our own scripts
 * (`scripts/sample-model.mjs`, `scripts/sample-pictures.mjs`).
 */
export const showcaseDemo: TemplateDemo = {
  facts: {
    name: "Tamy Pottery",
    offer: "One clay water jug, thrown by hand, that keeps water cool with no fridge.",
    logo: { main: demoPictureId("logo"), dark: null },
    colors: { main: "#9A4A2A", accent: "#E7C9A0", background: null, text: null },
    fonts: { heading: null, body: null },
    // Written as text, never as links: the sample store leads nobody to a real account.
    channels: [
      { channel: "email", handle: "hello@tamy.example" },
      { channel: "instagram", handle: "@tamy.pottery" },
    ],
    country: "EG",
    languages: ["en", "ar"],
    defaultLanguage: "en",
    contact: demoContact({ phone: "+201000000002", email: "hello@tamy.example", governorate: "CAI", area: "4", street: "5 Sample Lane", landmark: "The potters' yard" }),
  },
  settings: {
    site: {
      announcement: { show: true, text: t("A sample store: look around, nothing here is sold.", "ده متجر تجريبي: اتفرج براحتك، مفيش حاجة هنا للبيع.") },
      policies: {
        returns: t("A jug that arrives broken is replaced at no cost.", "لو القلّة وصلت مكسورة بنبدّلها من غير أي تكلفة."),
        shipping: t("Wrapped by hand and delivered across Egypt.", "بنلفّها بإيدينا ونوصّلها لكل مصر."),
        privacy: t("This sample store keeps nothing about you.", "المتجر التجريبي ده مش بيحتفظ بأي حاجة عنك."),
        terms: t("Prices and products here are samples to show the template.", "الأسعار والمنتجات هنا أمثلة عشان نوريك شكل القالب."),
      },
    },
    home: {
      hero: {
        title: t("Cool water, kept by clay", "ماية ساقعة، والطين هو اللي بيساقعها"),
        text: t("A qolla thrown by hand. The clay breathes, so the water inside stays cool all day with no fridge.", "قلّة معمولة بالإيد. الطين بيتنفّس، فالماية اللي جوّاها بتفضل ساقعة طول اليوم من غير تلاجة."),
        picture: demoPictureId("hero"),
        model: demoPictureId("model"),
      },
      highlights: {
        items: [
          { title: t("Local clay", "طين محلي"), text: t("Dug and sieved near the workshop, then left to rest for a month.", "بنجيبه ونغربله جنب الورشة، ونسيبه يرتاح شهر.") },
          { title: t("Thrown by hand", "معمولة بالإيد"), text: t("Each jug is shaped on the wheel, so no two are quite the same.", "كل قلّة بتتشكّل على الدولاب، فمفيش اتنين زي بعض بالظبط.") },
          { title: t("Cools by itself", "بتساقع لوحدها"), text: t("Water seeps into the wall and dries off it, taking the heat with it.", "الماية بتنشّ في الحيطة وتنشف منها، وتاخد السخونية معاها.") },
        ],
      },
      story: {
        text: t(
          "We dig the clay, sieve it and let it rest. Then every jug is thrown on the wheel, pressed with three bands, dried in the shade for a week and fired once.\n\nThe natural one keeps the clay's own colour. The black one is smoked in the kiln. The white one is dipped in a thin coat of white clay.",
          "بنحفر الطين ونغربله ونسيبه يرتاح. بعدها كل قلّة بتتعمل على الدولاب، ونعلّم عليها 3 خطوط، وتنشف في الضل أسبوع، وتدخل الفرن مرة واحدة.\n\nالطبيعي بيفضل بلون الطين. الأسود بيتدخّن في الفرن. والأبيض بيتغطّس في طبقة رفيعة من طين أبيض.",
        ),
        picture: demoPictureId("story"),
      },
      questions: {
        items: [
          { question: t("How cold does the water get?", "الماية بتبقى ساقعة قد إيه؟"), answer: t("Cooler than the room, never as cold as a fridge. It works best in a breeze, out of the sun.", "أسقع من الأوضة، بس مش زي التلاجة. بتشتغل أحسن في الهوا وبعيد عن الشمس.") },
          { question: t("Why is the outside damp?", "ليه برّاها بيبقى مبلول؟"), answer: t("That is how it cools: a little water comes through the clay and dries. Stand it on a plate.", "هي دي طريقة التبريد: شوية ماية بتعدّي من الطين وتنشف. حطّها على طبق.") },
          { question: t("How do I clean it?", "أنضّفها إزاي؟"), answer: t("Rinse it with clean water only. No soap: the clay keeps its taste.", "اشطفها بماية نضيفة بس. من غير صابون: الطين بيمسك الطعم.") },
        ],
      },
    },
    about: {
      text: t("We are a small pottery that makes one thing well: the qolla, the clay jug that kept water cool long before fridges.", "إحنا فاخورة صغيرة بتعمل حاجة واحدة كويس: القلّة، اللي كانت بتساقع الماية قبل التلاجات بكتير."),
      picture: demoPictureId("about"),
    },
  },
  categories: [{ slug: "jugs", name: t("Jugs", "قلل") }],
  // What the product states: its page lists them. The store has no filters.
  filters: [
    { name: t("Clay", "الطين"), choices: [t("Local red clay", "طين أحمر محلي")] },
    { name: t("Height", "الطول"), choices: [t("25 cm", "25 سم")] },
    { name: t("Holds", "السعة"), choices: [t("1.5 litres", "1.5 لتر")] },
  ],
  products: [
    {
      slug: "the-qolla",
      picture: "qolla-natural",
      more: ["qolla-top"],
      title: t("The qolla", "القلّة"),
      description: t("A clay water jug, thrown by hand and fired once. Fill it, stand it in the air, and drink it cool.", "قلّة طين، معمولة بالإيد ومحروقة مرة واحدة. املاها، وحطّها في الهوا، واشربها ساقعة."),
      category: "jugs",
      specs: [0],
      price: egp(650),
      compareAt: null,
      available: true,
      age: 1,
      option: {
        name: t("Finish", "اللون"),
        values: [
          { label: t("Natural clay", "طين طبيعي"), extra: 0, picture: "qolla-natural" },
          { label: t("Smoked black", "أسود مدخّن"), extra: egp(100), picture: "qolla-smoke" },
          { label: t("White slip", "أبيض"), extra: egp(50), picture: "qolla-white" },
        ],
      },
    },
  ],
  pictures: {
    logo: { kind: "logo", alt: t("Tamy Pottery's logo", "شعار فخار طمي") },
    model: { kind: "model", alt: t("The qolla in 3D", "القلّة ثلاثية الأبعاد") },
    hero: { kind: "square", alt: t("The qolla in natural clay", "القلّة بلون الطين الطبيعي") },
    story: { kind: "square", alt: t("Three qollas: white, natural and black", "3 قلل: أبيض وطبيعي وأسود") },
    about: { kind: "wide", alt: t("Three qollas side by side", "3 قلل جنب بعض") },
    "qolla-natural": { kind: "square", alt: t("The qolla in natural clay", "القلّة بلون الطين الطبيعي") },
    "qolla-smoke": { kind: "square", alt: t("The qolla, smoked black", "القلّة السودة المدخّنة") },
    "qolla-white": { kind: "square", alt: t("The qolla in white slip", "القلّة البيضا") },
    "qolla-top": { kind: "square", alt: t("The qolla's mouth, from above", "بُق القلّة من فوق") },
  },
  cart: [{ product: 0, quantity: 1, value: 0 }],
  delivery: { name: t("Delivery across Egypt", "توصيل لكل مصر"), cost: egp(60), freeOver: null, time: t("In 3 to 5 days", "من 3 لـ 5 أيام") },
};
