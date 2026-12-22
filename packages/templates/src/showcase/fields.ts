import type { Field, FieldGroup } from "../kit/fields.ts";
import { siteFields, siteGroups } from "../kit/site-content.ts";
import { themeFields } from "../kit/theme-fields.ts";
import { BOUNDS } from "./schema.ts";

/** How the editor shows each of Showcase's settings: its label in English and Arabic, its input kind, its group and its order (the order here). */
export const showcaseGroups: FieldGroup[] = [
  { key: "look", label: { en: "Look", ar: "المظهر" } },
  { key: "header", label: { en: "Header and footer", ar: "أول الصفحة وآخرها" } },
  { key: "hero", label: { en: "Home: the product on stage", ar: "الرئيسية: المنتج في الواجهة" }, page: "home" },
  { key: "highlights", label: { en: "Home: details", ar: "الرئيسية: التفاصيل" }, page: "home" },
  { key: "story", label: { en: "Home: how it is made", ar: "الرئيسية: بيتعمل إزاي" }, page: "home" },
  { key: "buy", label: { en: "Home: buying", ar: "الرئيسية: الشرا" }, page: "home" },
  { key: "questions", label: { en: "Home: questions", ar: "الرئيسية: الأسئلة" }, page: "home" },
  { key: "about", label: { en: "About page", ar: "صفحة إحنا مين" }, page: "about" },
  { key: "contact", label: { en: "Contact page", ar: "صفحة كلمنا" }, page: "contact" },
  { key: "notFound", label: { en: "Page not found", ar: "الصفحة مش موجودة" }, page: "notFound" },
  ...siteGroups,
];

const title = (path: string, group: string): Field => ({ path, kind: "text", group, label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title });
const show = (path: string, group: string): Field => ({ path, kind: "toggle", group, label: { en: "Show this section", ar: "اعرض القسم ده" } });
const fromBrief = { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." };

export const showcaseFields: Field[] = [
  ...themeFields,
  { path: "header.showName", kind: "toggle", group: "header", label: { en: "Show the name beside the logo", ar: "اعرض الاسم جنب الشعار" } },
  { path: "footer.note", kind: "text", group: "header", label: { en: "A line in the footer", ar: "سطر في آخر الصفحة" }, max: BOUNDS.line },

  { ...title("home.hero.title", "hero"), hint: { en: "Empty: your product's name.", ar: "لو فاضي: اسم منتجك." } },
  { path: "home.hero.text", kind: "longText", group: "hero", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.text },
  { path: "home.hero.model", kind: "model", group: "hero", label: { en: "3D model", ar: "موديل ثلاثي الأبعاد" }, hint: { en: "Shoppers turn it with a finger. Shown on the home page and on the product's page.", ar: "اللي بيشتري يلفّه بصباعه. بيظهر في الرئيسية وفي صفحة المنتج." } },
  { path: "home.hero.picture", kind: "picture", group: "hero", label: { en: "Picture", ar: "الصورة" }, hint: { en: "Shown while the model loads, and where there is none. Empty: your product's first picture.", ar: "بتظهر لحد ما الموديل يحمّل، ومكانه لو مفيش. لو فاضي: أول صورة لمنتجك." }, ratio: [1, 1] },
  { path: "home.hero.turn", kind: "toggle", group: "hero", label: { en: "Turn the model as the page scrolls", ar: "لفّ الموديل مع نزول الصفحة" } },

  show("home.highlights.show", "highlights"),
  title("home.highlights.title", "highlights"),
  { path: "home.highlights.items", kind: "list", group: "highlights", label: { en: "Details", ar: "التفاصيل" }, max: BOUNDS.details, itemTitle: "title" },
  { path: "home.highlights.items[].title", kind: "text", group: "highlights", label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title },
  { path: "home.highlights.items[].text", kind: "text", group: "highlights", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  show("home.story.show", "story"),
  title("home.story.title", "story"),
  { path: "home.story.text", kind: "longText", group: "story", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.long },
  { path: "home.story.picture", kind: "picture", group: "story", label: { en: "Picture", ar: "الصورة" }, ratio: [1, 1] },

  { ...title("home.buy.title", "buy"), hint: { en: "Above the price, the choices and the button.", ar: "فوق السعر والاختيارات والزرار." } },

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
