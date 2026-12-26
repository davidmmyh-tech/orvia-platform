import { demoContact, demoPictureId, egp, type TemplateDemo } from "../kit/demo.ts";
import type { Localized } from "../kit/localized.ts";

const t = (en: string, ar: string): Localized => ({ en, ar });

/**
 * Essential's sample store (docs/features/sites/demo.md): a home goods shop with a story to tell,
 * which is what Essential's full home page is for. Made up: no such business.
 */
export const essentialDemo: TemplateDemo = {
  facts: {
    name: "Sandstone Home",
    offer: "Home goods made in Egypt: kitchen, living room and linen, chosen one by one.",
    logo: { main: demoPictureId("logo"), dark: null },
    colors: { main: "#9A4A2A", accent: "#E8C07A", background: null, text: null },
    fonts: { heading: null, body: null },
    // Written as text, never as links: the sample store leads nobody to a real account.
    channels: [
      { channel: "email", handle: "hello@sandstone.example" },
      { channel: "instagram", handle: "@sandstone.home" },
    ],
    country: "EG",
    languages: ["en", "ar"],
    defaultLanguage: "en",
    contact: demoContact({ phone: "+201000000001", email: "hello@sandstone.example", governorate: "CAI", area: "49", street: "12 Sample Street", landmark: "Ground floor" }),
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
    home: {
      hero: {
        title: t("Made for the way you live at home", "معمول لطريقتك في البيت"),
        text: t("Kitchen, living room and linen pieces, made by workshops across Egypt.", "حاجات للمطبخ والصالة والمفارش، معمولة في ورش من كل مصر."),
        picture: demoPictureId("hero"),
      },
      story: { picture: demoPictureId("story") },
    },
    about: {
      text: t(
        "Sandstone Home started as a small table at a weekend market. Today we work with a few workshops across Egypt and choose every piece by hand.",
        "ساندستون هوم بدأ ترابيزة صغيرة في سوق آخر الأسبوع. النهارده بنشتغل مع كام ورشة في مصر وبنختار كل قطعة بإيدينا.",
      ),
      picture: demoPictureId("about"),
    },
  },
  categories: [
    { slug: "kitchen", name: t("Kitchen", "المطبخ") },
    { slug: "living-room", name: t("Living room", "الصالة") },
    { slug: "linen", name: t("Linen", "المفارش") },
  ],
  filters: [{ name: t("Material", "الخامة"), choices: [t("Clay", "فخار"), t("Cotton", "قطن"), t("Wood", "خشب"), t("Copper", "نحاس")] }],
  products: [
    { slug: "clay-water-jug", picture: "clay-water-jug", title: t("Clay water jug", "قلة فخار"), description: t("Keeps water cool the old way. Hand-thrown in Fustat.", "بتبرّد المية على الطريقة القديمة. معمولة باليد في الفسطاط."), category: "kitchen", specs: [0], price: egp(320), compareAt: egp(380), available: true, age: 2 },
    { slug: "painted-clay-pitcher", picture: "painted-clay-pitcher", title: t("Painted clay pitcher", "إبريق فخار مرسوم"), description: t("A tall pitcher painted with bands by hand, for water or flowers.", "إبريق طويل مرسوم عليه خطوط باليد، للمية أو للورد."), category: "kitchen", specs: [0], price: egp(450), compareAt: null, available: true, age: 5 },
    { slug: "olive-wood-board", picture: "olive-wood-board", title: t("Olive wood board", "لوح تقطيع خشب زيتون"), description: t("A serving and cutting board from one piece of olive wood.", "لوح للتقديم والتقطيع من حتة واحدة خشب زيتون."), category: "kitchen", specs: [2], price: egp(540), compareAt: null, available: true, age: 9 },
    { slug: "glazed-bowls-set", picture: "glazed-bowls-set", title: t("Glazed bowls, set of four", "طقم 4 سلاطين ملوّنة"), description: t("Four bowls glazed in the colours of the Red Sea.", "4 سلاطين ملوّنة بألوان البحر الأحمر."), category: "kitchen", specs: [0], price: egp(680), compareAt: null, available: false, age: 14 },
    { slug: "palm-leaf-basket", picture: "palm-leaf-basket", title: t("Palm leaf basket", "سبت خوص"), description: t("Woven by hand in Siwa, for fruit, bread or anything else.", "متضفّر باليد في سيوة، للفاكهة أو العيش أو أي حاجة."), category: "living-room", specs: [2], price: egp(290), compareAt: null, available: true, age: 3 },
    { slug: "brass-lantern", picture: "brass-lantern", title: t("Brass lantern", "فانوس نحاس"), description: t("A pierced lantern that throws patterns on the walls.", "فانوس مخرّم بيرسم أشكال على الحيطة."), category: "living-room", specs: [3], price: egp(1250), compareAt: egp(1500), available: true, age: 20 },
    { slug: "cotton-throw", picture: "cotton-throw", title: t("Cotton throw", "شال قطن للكنبة"), description: t("Egyptian cotton, woven loose for warm evenings.", "قطن مصري، منسوج خفيف للسهرات الدافية."), category: "linen", specs: [1], price: egp(720), compareAt: null, available: true, age: 7 },
    {
      slug: "bed-sheet", picture: "bed-sheet",
      title: t("Bed sheet", "ملاية سرير"),
      description: t("A soft cotton sheet with two pillow cases.", "ملاية قطن ناعمة ومعاها كيسين مخدة."),
      category: "linen",
      specs: [1],
      price: egp(890),
      compareAt: null,
      available: true,
      age: 1,
      option: { name: t("Size", "المقاس"), values: [{ label: t("Single", "فردي"), extra: 0 }, { label: t("Double", "دبل"), extra: egp(200) }] },
    },
  ],
  pictures: {
    logo: { kind: "logo", alt: t("Sandstone Home's logo", "شعار ساندستون هوم") },
    hero: { kind: "wide", alt: t("A glazed bowl painted in red and white", "سلطانية ملوّنة بالأحمر والأبيض") },
    story: { kind: "wide", alt: t("A potter shaping plates by hand", "فخرانية بتشكّل أطباق بإيديها") },
    about: { kind: "wide", alt: t("A painting of a busy market street", "لوحة لشارع سوق زحمة") },
    "clay-water-jug": { kind: "square", alt: t("Clay water jug", "قلة فخار") },
    "painted-clay-pitcher": { kind: "square", alt: t("A tall clay pitcher painted with dark bands", "إبريق فخار طويل عليه خطوط غامقة") },
    "olive-wood-board": { kind: "square", alt: t("Olive wood board", "لوح تقطيع خشب زيتون") },
    "glazed-bowls-set": { kind: "square", alt: t("Glazed bowls, set of four", "طقم 4 سلاطين ملوّنة") },
    "palm-leaf-basket": { kind: "square", alt: t("Palm leaf basket", "سبت خوص") },
    "brass-lantern": { kind: "square", alt: t("Brass lantern", "فانوس نحاس") },
    "cotton-throw": { kind: "square", alt: t("Cotton throw", "شال قطن للكنبة") },
    "bed-sheet": { kind: "square", alt: t("Bed sheet", "ملاية سرير") },
  },
  cart: [
    { product: 0, quantity: 2 },
    { product: 7, quantity: 1, value: 1 },
  ],
  delivery: { name: t("Delivery across Egypt", "توصيل لكل مصر"), cost: egp(60), freeOver: egp(1500), time: t("2 to 5 working days", "من 2 لـ 5 أيام شغل") },
};
