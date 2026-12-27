import type { Field, FieldGroup } from "../kit/fields.ts";
import { siteFields, siteGroups } from "../kit/site-content.ts";
import { themeFields } from "../kit/theme-fields.ts";
import { BOUNDS } from "./schema.ts";

/** How the editor shows each of Premiere's settings: its label in English and Arabic, its input kind, its group and its order (the order here). */
export const premiereGroups: FieldGroup[] = [
  { key: "look", label: { en: "Look", ar: "المظهر" } },
  { key: "header", label: { en: "Header and footer", ar: "أول الصفحة وآخرها" } },
  { key: "hero", label: { en: "Home: opening words", ar: "الرئيسية: كلام البداية" }, page: "home" },
  { key: "film", label: { en: "Home: the film", ar: "الرئيسية: الفيلم" }, page: "home" },
  { key: "buy", label: { en: "Home: buying", ar: "الرئيسية: الشرا" }, page: "home" },
  { key: "highlights", label: { en: "Home: details", ar: "الرئيسية: التفاصيل" }, page: "home" },
  { key: "story", label: { en: "Home: how it is made", ar: "الرئيسية: بيتعمل إزاي" }, page: "home" },
  { key: "questions", label: { en: "Home: questions", ar: "الرئيسية: الأسئلة" }, page: "home" },
  { key: "about", label: { en: "About page", ar: "صفحة إحنا مين" }, page: "about" },
  { key: "contact", label: { en: "Contact page", ar: "صفحة كلمنا" }, page: "contact" },
  { key: "notFound", label: { en: "Page not found", ar: "الصفحة مش موجودة" }, page: "notFound" },
  ...siteGroups,
];

const title = (path: string, group: string): Field => ({ path, kind: "text", group, label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title });
const show = (path: string, group: string): Field => ({ path, kind: "toggle", group, label: { en: "Show this section", ar: "اعرض القسم ده" } });
const fromBrief = { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." };

export const premiereFields: Field[] = [
  ...themeFields,
  { path: "header.showName", kind: "toggle", group: "header", label: { en: "Show the name beside the logo", ar: "اعرض الاسم جنب الشعار" } },
  { path: "footer.note", kind: "text", group: "header", label: { en: "A line in the footer", ar: "سطر في آخر الصفحة" }, max: BOUNDS.line },

  { ...title("home.hero.title", "hero"), hint: { en: "Over the start of the film. Empty: your product's name.", ar: "فوق أول الفيلم. لو فاضي: اسم منتجك." } },
  { path: "home.hero.text", kind: "longText", group: "hero", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.text },

  {
    path: "home.film.video",
    kind: "video",
    group: "film",
    label: { en: "Film for a wide screen", ar: "الفيلم للشاشة العريضة" },
    hint: { en: "Fills the screen and moves with the scroll. The Videographer makes it from your product's photos.", ar: "بيملا الشاشة وبيتحرك مع النزول في الصفحة. مصوّر الفيديو بيعمله من صور منتجك." },
    ratio: [16, 9],
  },
  { path: "home.film.phone", kind: "video", group: "film", label: { en: "Film for a phone", ar: "الفيلم للموبايل" }, hint: { en: "The same film, tall. Empty: the wide one, its middle showing.", ar: "نفس الفيلم بالطول. لو فاضي: العريض، وبيظهر النص بتاعه." }, ratio: [9, 16] },
  { path: "home.hero.picture", kind: "picture", group: "film", label: { en: "Picture", ar: "الصورة" }, hint: { en: "Fills the screen while there is no film. Empty: your product's first picture.", ar: "بتملا الشاشة لو مفيش فيلم. لو فاضي: أول صورة لمنتجك." }, ratio: [16, 9] },
  { path: "home.film.beats", kind: "list", group: "film", label: { en: "What is told over the film", ar: "الكلام اللي بيظهر فوق الفيلم" }, hint: { en: "One at a time as the page scrolls.", ar: "واحد واحد مع النزول في الصفحة." }, max: BOUNDS.beats, itemTitle: "title" },
  { path: "home.film.beats[].title", kind: "text", group: "film", label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title },
  { path: "home.film.beats[].text", kind: "text", group: "film", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  { ...title("home.buy.title", "buy"), hint: { en: "Above the price, the choices and the button.", ar: "فوق السعر والاختيارات والزرار." } },

  show("home.highlights.show", "highlights"),
  title("home.highlights.title", "highlights"),
  { path: "home.highlights.items", kind: "list", group: "highlights", label: { en: "Details", ar: "التفاصيل" }, max: BOUNDS.details, itemTitle: "title" },
  { path: "home.highlights.items[].title", kind: "text", group: "highlights", label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title },
  { path: "home.highlights.items[].text", kind: "text", group: "highlights", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  show("home.story.show", "story"),
  title("home.story.title", "story"),
  { path: "home.story.text", kind: "longText", group: "story", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.long },
  { path: "home.story.picture", kind: "picture", group: "story", label: { en: "Picture", ar: "الصورة" }, ratio: [1, 1] },

  show("home.questions.show", "questions"),
  title("home.questions.title", "questions"),
  { path: "home.questions.items", kind: "list", group: "questions", label: { en: "Questions", ar: "الأسئلة" }, max: BOUNDS.questions, itemTitle: "question" },
  { path: "home.questions.items[].question", kind: "text", group: "questions", label: { en: "Question", ar: "السؤال" }, max: BOUNDS.title },
  { path: "home.questions.items[].answer", kind: "longText", group: "questions", label: { en: "Answer", ar: "الإجابة" }, max: BOUNDS.text },

  title("about.title", "about"),
  { path: "about.text", kind: "longText", group: "about", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.long },
  { path: "about.picture", kind: "picture", group: "about", label: { en: "Picture", ar: "الصورة" }, ratio: [16, 9] },

  title("contact.title", "contact"),
  { path: "contact.text", kind: "longText", group: "contact", label: { en: "Text", ar: "النص" }, max: BOUNDS.text },

  title("notFound.title", "notFound"),
  { path: "notFound.text", kind: "text", group: "notFound", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  ...siteFields,
];
