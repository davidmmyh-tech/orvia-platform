import type { Field, FieldGroup } from "../kit/fields.ts";
import { siteFields, siteGroups } from "../kit/site-content.ts";
import { themeFields } from "../kit/theme-fields.ts";
import { BOUNDS } from "./schema.ts";

/** How the editor shows each of Shelf's settings: its label in English and Arabic, its input kind, its group and its order (the order here). */
export const shelfGroups: FieldGroup[] = [
  { key: "look", label: { en: "Look", ar: "المظهر" } },
  { key: "header", label: { en: "Header and footer", ar: "أول الصفحة وآخرها" } },
  { key: "hero", label: { en: "Home: above the products", ar: "الرئيسية: فوق المنتجات" }, page: "home" },
  { key: "cards", label: { en: "Products", ar: "المنتجات" }, page: "home" },
  { key: "about", label: { en: "About page", ar: "صفحة إحنا مين" }, page: "about" },
  { key: "contact", label: { en: "Contact page", ar: "صفحة كلمنا" }, page: "contact" },
  ...siteGroups,
];

const title = (path: string, group: string): Field => ({ path, kind: "text", group, label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title });
const fromBrief = { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." };

export const shelfFields: Field[] = [
  ...themeFields,
  { path: "header.showName", kind: "toggle", group: "header", label: { en: "Show the name beside the logo", ar: "اعرض الاسم جنب الشعار" } },
  { path: "footer.note", kind: "text", group: "header", label: { en: "A line in the footer", ar: "سطر في آخر الصفحة" }, max: BOUNDS.line },

  { ...title("home.hero.title", "hero"), hint: { en: "Empty: your store's name.", ar: "لو فاضي: اسم متجرك." } },
  { path: "home.hero.text", kind: "longText", group: "hero", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.text },
  { path: "home.hero.picture", kind: "picture", group: "hero", label: { en: "Wide picture", ar: "صورة بالعرض" }, hint: { en: "Empty: the products come right after the text.", ar: "لو فاضي: المنتجات بتيجي بعد النص على طول." }, ratio: [16, 9] },

  {
    path: "cards.size",
    kind: "choice",
    group: "cards",
    label: { en: "Product size", ar: "حجم المنتج" },
    options: [
      { value: "large", label: { en: "Large, 3 in a row", ar: "كبير، 3 في الصف" } },
      { value: "small", label: { en: "Small, 5 in a row", ar: "صغير، 5 في الصف" } },
    ],
  },

  title("about.title", "about"),
  { path: "about.text", kind: "longText", group: "about", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.long },
  { path: "about.picture", kind: "picture", group: "about", label: { en: "Picture", ar: "الصورة" }, ratio: [16, 9] },

  title("contact.title", "contact"),
  { path: "contact.text", kind: "longText", group: "contact", label: { en: "Text", ar: "النص" }, max: BOUNDS.text },

  ...siteFields,
];
