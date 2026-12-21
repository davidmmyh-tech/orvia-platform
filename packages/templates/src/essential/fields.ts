import type { Field, FieldGroup } from "../kit/fields.ts";
import { siteFields, siteGroups } from "../kit/site-content.ts";
import { BOUNDS } from "./schema.ts";

/**
 * How the editor shows each of Essential's settings: its label in English and Arabic, its input
 * kind, its group and its order (the order here). Nothing about how a setting looks on the page.
 */
export const essentialGroups: FieldGroup[] = [
  { key: "look", label: { en: "Look", ar: "المظهر" } },
  { key: "header", label: { en: "Header and footer", ar: "أول الصفحة وآخرها" } },
  { key: "hero", label: { en: "Home: opening", ar: "الرئيسية: البداية" }, page: "home" },
  { key: "products", label: { en: "Home: products", ar: "الرئيسية: المنتجات" }, page: "home" },
  { key: "highlights", label: { en: "Home: highlights", ar: "الرئيسية: المزايا" }, page: "home" },
  { key: "story", label: { en: "Home: story", ar: "الرئيسية: القصة" }, page: "home" },
  { key: "closing", label: { en: "Home: closing", ar: "الرئيسية: الختام" }, page: "home" },
  { key: "about", label: { en: "About page", ar: "صفحة إحنا مين" }, page: "about" },
  { key: "contact", label: { en: "Contact page", ar: "صفحة كلمنا" }, page: "contact" },
  { key: "notFound", label: { en: "Page not found", ar: "الصفحة مش موجودة" } },
  ...siteGroups,
];

const brandHint = { en: "Empty: your brand kit's.", ar: "لو فاضي: من هوية علامتك." };
const title = (path: string, group: string): Field => ({ path, kind: "text", group, label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title });
const show = (path: string, group: string): Field => ({ path, kind: "toggle", group, label: { en: "Show this section", ar: "اعرض القسم ده" } });
const picture = (path: string, group: string): Field => ({ path, kind: "picture", group, label: { en: "Picture", ar: "الصورة" }, ratio: [4, 3] });
const button = (path: string, group: string): Field[] => [
  { path: `${path}.label`, kind: "text", group, label: { en: "Button text", ar: "نص الزر" }, max: BOUNDS.button },
  { path: `${path}.to`, kind: "link", group, label: { en: "Button leads to", ar: "الزر بيودّي على" } },
];
const points = (path: string, group: string, label: Field["label"], max: number): Field[] => [
  { path, kind: "list", group, label, max, itemTitle: "title" },
  { path: `${path}[].title`, kind: "text", group, label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title },
  { path: `${path}[].text`, kind: "text", group, label: { en: "Text", ar: "النص" }, max: BOUNDS.line },
];

export const essentialFields: Field[] = [
  { path: "theme.colors.main", kind: "color", group: "look", label: { en: "Main colour", ar: "اللون الأساسي" }, hint: brandHint },
  { path: "theme.colors.accent", kind: "color", group: "look", label: { en: "Accent colour", ar: "لون التمييز" }, hint: { en: "Empty: your brand kit's, or the main colour.", ar: "لو فاضي: من هوية علامتك، أو اللون الأساسي." } },
  { path: "theme.colors.background", kind: "color", group: "look", label: { en: "Background", ar: "الخلفية" }, hint: brandHint },
  { path: "theme.colors.text", kind: "color", group: "look", label: { en: "Text colour", ar: "لون النص" }, hint: brandHint },
  { path: "theme.headingFont", kind: "font", group: "look", label: { en: "Headings font", ar: "خط العناوين" }, hint: brandHint },
  { path: "theme.bodyFont", kind: "font", group: "look", label: { en: "Text font", ar: "خط النص" }, hint: brandHint },
  {
    path: "theme.corners",
    kind: "choice",
    group: "look",
    label: { en: "Corners", ar: "الزوايا" },
    options: [
      { value: "sharp", label: { en: "Sharp", ar: "حادة" } },
      { value: "soft", label: { en: "Soft", ar: "ناعمة" } },
      { value: "round", label: { en: "Round", ar: "مدوّرة" } },
    ],
  },
  { path: "header.showName", kind: "toggle", group: "header", label: { en: "Show the name beside the logo", ar: "اعرض الاسم جنب الشعار" } },
  { path: "footer.note", kind: "text", group: "header", label: { en: "A line in the footer", ar: "سطر في آخر الصفحة" }, max: BOUNDS.line },

  { ...title("home.hero.title", "hero"), hint: { en: "Empty: your store's name.", ar: "لو فاضي: اسم متجرك." } },
  { path: "home.hero.text", kind: "longText", group: "hero", label: { en: "Text", ar: "النص" }, hint: { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." }, max: BOUNDS.text },
  ...button("home.hero.button", "hero"),
  picture("home.hero.picture", "hero"),
  {
    path: "home.hero.layout",
    kind: "choice",
    group: "hero",
    label: { en: "Layout", ar: "التخطيط" },
    options: [
      { value: "split", label: { en: "Text beside the picture", ar: "النص جنب الصورة" } },
      { value: "centered", label: { en: "Centered, picture below", ar: "في النص والصورة تحته" } },
    ],
  },

  { ...show("home.products.show", "products"), hint: { en: "The first of the products on your store. Nothing shows until you publish one.", ar: "أول المنتجات في متجرك. مفيش حاجة هتظهر لحد ما تنشر منتج." } },
  title("home.products.title", "products"),

  show("home.highlights.show", "highlights"),
  title("home.highlights.title", "highlights"),
  ...points("home.highlights.items", "highlights", { en: "Highlights", ar: "المزايا" }, BOUNDS.highlights),

  show("home.story.show", "story"),
  title("home.story.title", "story"),
  { path: "home.story.text", kind: "longText", group: "story", label: { en: "Text", ar: "النص" }, hint: { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." }, max: BOUNDS.long },
  picture("home.story.picture", "story"),
  ...button("home.story.button", "story"),

  show("home.closing.show", "closing"),
  title("home.closing.title", "closing"),
  { path: "home.closing.text", kind: "text", group: "closing", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },
  ...button("home.closing.button", "closing"),

  title("about.title", "about"),
  { path: "about.text", kind: "longText", group: "about", label: { en: "Text", ar: "النص" }, hint: { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." }, max: BOUNDS.long },
  picture("about.picture", "about"),
  ...points("about.values", "about", { en: "What you stand for", ar: "اللي بتؤمن بيه" }, BOUNDS.values),

  title("contact.title", "contact"),
  { path: "contact.text", kind: "longText", group: "contact", label: { en: "Text", ar: "النص" }, max: BOUNDS.text },

  title("notFound.title", "notFound"),
  { path: "notFound.text", kind: "text", group: "notFound", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  ...siteFields,
];
