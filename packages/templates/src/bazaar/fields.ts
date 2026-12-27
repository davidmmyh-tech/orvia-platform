import type { Field, FieldGroup } from "../kit/fields.ts";
import { siteFields, siteGroups } from "../kit/site-content.ts";
import { themeFields } from "../kit/theme-fields.ts";
import { BOUNDS } from "./schema.ts";

/** How the editor shows each of Bazaar's settings, in the order of the page. */
export const bazaarGroups: FieldGroup[] = [
  { key: "look", label: { en: "Look", ar: "المظهر" } },
  { key: "header", label: { en: "Header and footer", ar: "أول الصفحة وآخرها" } },
  { key: "hero", label: { en: "Home: opening", ar: "الرئيسية: البداية" }, page: "home" },
  { key: "sections", label: { en: "Home: sections and offers", ar: "الرئيسية: الأقسام والعروض" }, page: "home" },
  { key: "banner", label: { en: "Home: banner", ar: "الرئيسية: البانر" }, page: "home" },
  { key: "reasons", label: { en: "Home: reasons to buy", ar: "الرئيسية: ليه تشتري من هنا" }, page: "home" },
  { key: "about", label: { en: "About page", ar: "صفحة إحنا مين" }, page: "about" },
  { key: "contact", label: { en: "Contact page", ar: "صفحة كلمنا" }, page: "contact" },
  { key: "notFound", label: { en: "Page not found", ar: "الصفحة مش موجودة" }, page: "notFound" },
  ...siteGroups,
];

const title = (path: string, group: string, label: Field["label"] = { en: "Title", ar: "العنوان" }): Field => ({ path, kind: "text", group, label, max: BOUNDS.title });
const text = (path: string, group: string, max: number): Field => ({ path, kind: max > BOUNDS.line ? "longText" : "text", group, label: { en: "Text", ar: "النص" }, max });
const show = (path: string, group: string, label: Field["label"], hint?: Field["hint"]): Field => ({ path, kind: "toggle", group, label, ...(hint ? { hint } : {}) });
const points = (path: string, group: string, label: Field["label"], max: number): Field[] => [
  { path, kind: "list", group, label, max, itemTitle: "title" },
  title(`${path}[].title`, group),
  text(`${path}[].text`, group, BOUNDS.line),
];
const fromBrief = { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." };

export const bazaarFields: Field[] = [
  ...themeFields,
  { path: "header.showName", kind: "toggle", group: "header", label: { en: "Show the name beside the logo", ar: "اعرض الاسم جنب الشعار" } },
  { path: "footer.note", kind: "text", group: "header", label: { en: "A line in the footer", ar: "سطر في آخر الصفحة" }, max: BOUNDS.line },

  { ...title("home.hero.title", "hero"), hint: { en: "Empty: your store's name.", ar: "لو فاضي: اسم متجرك." } },
  { ...text("home.hero.text", "hero", BOUNDS.text), hint: fromBrief },
  { path: "home.hero.button", kind: "text", group: "hero", label: { en: "Button text", ar: "نص الزر" }, hint: { en: "Leads to all your products.", ar: "بيودّي على كل منتجاتك." }, max: BOUNDS.button },
  { path: "home.hero.picture", kind: "picture", group: "hero", label: { en: "Picture", ar: "الصورة" }, hint: { en: "Empty: a product from each of three sections.", ar: "لو فاضية: منتج من كل قسم من 3 أقسام." }, ratio: [4, 3] },

  show("home.categories.show", "sections", { en: "Show the sections' doors", ar: "اعرض أبواب الأقسام" }, { en: "Your first categories, each with the picture of its first product.", ar: "أول فئات عندك، كل واحدة بصورة أول منتج فيها." }),
  title("home.categories.title", "sections", { en: "Sections' title", ar: "عنوان الأقسام" }),
  show("home.offers.show", "sections", { en: "Show the offers", ar: "اعرض العروض" }, { en: "Products with a sale price or a discount. Nothing shows while there are none.", ar: "المنتجات اللي عليها سعر مخفّض أو خصم. مفيش حاجة هتظهر لو مفيش عروض." }),
  title("home.offers.title", "sections", { en: "Offers' title", ar: "عنوان العروض" }),
  show("home.shelves.show", "sections", { en: "Show a shelf for each section", ar: "اعرض رف لكل قسم" }),
  show("home.products.show", "sections", { en: "Show products from the whole store", ar: "اعرض منتجات من كل المتجر" }),
  title("home.products.title", "sections", { en: "Whole store's title", ar: "عنوان منتجات المتجر" }),

  show("home.banner.show", "banner", { en: "Show the banner", ar: "اعرض البانر" }),
  { ...title("home.banner.title", "banner"), hint: { en: "The banner shows once this is written.", ar: "البانر بيظهر لما تكتب العنوان." } },
  text("home.banner.text", "banner", BOUNDS.line),
  { path: "home.banner.button.label", kind: "text", group: "banner", label: { en: "Button text", ar: "نص الزر" }, max: BOUNDS.button },
  { path: "home.banner.button.to", kind: "link", group: "banner", label: { en: "Button leads to", ar: "الزر بيودّي على" } },
  { path: "home.banner.picture", kind: "picture", group: "banner", label: { en: "Picture", ar: "الصورة" }, ratio: [16, 9] },

  show("home.reasons.show", "reasons", { en: "Show this section", ar: "اعرض القسم ده" }),
  ...points("home.reasons.items", "reasons", { en: "Reasons", ar: "الأسباب" }, BOUNDS.reasons),

  title("about.title", "about"),
  { ...text("about.text", "about", BOUNDS.long), hint: fromBrief },
  { path: "about.picture", kind: "picture", group: "about", label: { en: "Picture", ar: "الصورة" }, ratio: [4, 3] },
  ...points("about.values", "about", { en: "What you stand for", ar: "اللي بتؤمن بيه" }, BOUNDS.values),

  title("contact.title", "contact"),
  text("contact.text", "contact", BOUNDS.text),

  title("notFound.title", "notFound"),
  text("notFound.text", "notFound", BOUNDS.line),

  ...siteFields,
];
