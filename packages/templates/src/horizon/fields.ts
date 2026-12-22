import type { Field, FieldGroup } from "../kit/fields.ts";
import { siteFields, siteGroups } from "../kit/site-content.ts";
import { themeFields } from "../kit/theme-fields.ts";
import { BOUNDS } from "./schema.ts";

/**
 * How the editor shows each of Horizon's settings: its label in English and Arabic, its input
 * kind, its group and its order (the order here). Nothing about how a setting looks on the page.
 */
export const horizonGroups: FieldGroup[] = [
  { key: "look", label: { en: "Look", ar: "المظهر" } },
  { key: "header", label: { en: "Header and footer", ar: "أول الصفحة وآخرها" } },
  { key: "hero", label: { en: "Home: opening scene", ar: "الرئيسية: مشهد البداية" }, page: "home" },
  { key: "products", label: { en: "Home: collection", ar: "الرئيسية: المجموعة" }, page: "home" },
  { key: "route", label: { en: "Home: the route", ar: "الرئيسية: الطريق" }, page: "home" },
  { key: "closing", label: { en: "Home: closing", ar: "الرئيسية: الختام" }, page: "home" },
  { key: "about", label: { en: "About page", ar: "صفحة إحنا مين" }, page: "about" },
  { key: "contact", label: { en: "Contact page", ar: "صفحة كلمنا" }, page: "contact" },
  { key: "notFound", label: { en: "Page not found", ar: "الصفحة مش موجودة" }, page: "notFound" },
  ...siteGroups,
];

const title = (path: string, group: string): Field => ({ path, kind: "text", group, label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title });
const show = (path: string, group: string): Field => ({ path, kind: "toggle", group, label: { en: "Show this section", ar: "اعرض القسم ده" } });
const fromBrief = { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." };
const seeThrough = { en: "A PNG or WebP with a see-through background, the same size as the scene's picture.", ar: "صورة PNG أو WebP خلفيتها شفافة، بنفس مقاس صورة المشهد." };

export const horizonFields: Field[] = [
  ...themeFields.map((field) =>
    field.path === "theme.colors.background"
      ? { ...field, hint: { en: "Empty: a night shade of your main colour.", ar: "لو فاضي: درجة ليلي من لونك الأساسي." } }
      : field.path === "theme.colors.text"
        ? { ...field, hint: { en: "Empty: light text on the night background.", ar: "لو فاضي: نص فاتح على خلفية الليل." } }
        : field,
  ),
  { path: "header.showName", kind: "toggle", group: "header", label: { en: "Show the name beside the logo", ar: "اعرض الاسم جنب الشعار" } },
  { path: "footer.note", kind: "text", group: "header", label: { en: "A line in the footer", ar: "سطر في آخر الصفحة" }, max: BOUNDS.line },

  { ...title("home.hero.title", "hero"), hint: { en: "Empty: your store's name.", ar: "لو فاضي: اسم متجرك." } },
  { path: "home.hero.text", kind: "longText", group: "hero", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.text },
  { path: "home.hero.picture", kind: "picture", group: "hero", label: { en: "Scene picture", ar: "صورة المشهد" }, hint: { en: "The whole scene behind the title. Alone, it is the opening's picture.", ar: "المشهد كله ورا العنوان. لوحدها، هي صورة البداية." }, ratio: [16, 10] },
  { path: "home.hero.rise", kind: "picture", group: "hero", label: { en: "What rises", ar: "اللي بيطلع" }, hint: { en: `It climbs from behind the foreground's horizon as the page scrolls: the moon, a product, a building. Keep it in the middle with room around it: a phone shows only the middle of the picture. ${seeThrough.en}`, ar: `بيطلع من ورا أفق المقدمة مع نزول الصفحة: القمر، منتج، مبنى. خليه في النص وحواليه مساحة: الموبايل بيعرض نص الصورة بس. ${seeThrough.ar}` }, ratio: [16, 10] },
  { path: "home.hero.front", kind: "picture", group: "hero", label: { en: "Foreground", ar: "المقدمة" }, hint: { en: `The ground in front, its sky see-through: it comes up into place, then carries the page on. ${seeThrough.en}`, ar: `الأرض اللي قدام، والسما فيها شفافة: بتطلع مكانها، وبعدين تكمّل بالصفحة. ${seeThrough.ar}` }, ratio: [16, 10] },
  { path: "home.hero.mark", kind: "text", group: "hero", label: { en: "Corner line", ar: "سطر في الركن" }, hint: { en: "A place, a year or a coordinate. May stay empty.", ar: "مكان أو سنة أو إحداثيات. ممكن يفضل فاضي." }, max: BOUNDS.mark },
  { path: "home.hero.move", kind: "toggle", group: "hero", label: { en: "Move the scenes as the page scrolls", ar: "حرّك المشاهد مع نزول الصفحة" }, hint: { en: "The opening and the collection. Off: both stand still.", ar: "البداية والمجموعة. لو مقفول: الاتنين ثابتين." } },

  { ...show("home.products.show", "products"), hint: { en: "Your first 6 products, passing sideways as shoppers scroll. Nothing shows until you publish one.", ar: "أول 6 منتجات عندك، بيعدّوا بالعرض مع نزول الصفحة. مفيش حاجة هتظهر لحد ما تنشر منتج." } },
  title("home.products.title", "products"),

  show("home.route.show", "route"),
  title("home.route.title", "route"),
  { path: "home.route.figure.value", kind: "text", group: "route", label: { en: "A number", ar: "رقم" }, hint: { en: "Written as it is read: 600 km, 48 h. May stay empty.", ar: "زي ما بيتقري: 600 كم، 48 ساعة. ممكن يفضل فاضي." }, max: BOUNDS.figure },
  { path: "home.route.figure.label", kind: "text", group: "route", label: { en: "What the number counts", ar: "الرقم ده بيعدّ إيه" }, max: BOUNDS.line },
  { path: "home.route.steps", kind: "list", group: "route", label: { en: "Steps", ar: "الخطوات" }, max: BOUNDS.steps, itemTitle: "title" },
  { path: "home.route.steps[].title", kind: "text", group: "route", label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title },
  { path: "home.route.steps[].text", kind: "text", group: "route", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  show("home.closing.show", "closing"),
  title("home.closing.title", "closing"),
  { path: "home.closing.text", kind: "text", group: "closing", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },
  { path: "home.closing.button.label", kind: "text", group: "closing", label: { en: "Button text", ar: "نص الزر" }, max: BOUNDS.button },
  { path: "home.closing.button.to", kind: "link", group: "closing", label: { en: "Button leads to", ar: "الزر بيودّي على" } },

  title("about.title", "about"),
  { path: "about.text", kind: "longText", group: "about", label: { en: "Text", ar: "النص" }, hint: fromBrief, max: BOUNDS.long },
  { path: "about.picture", kind: "picture", group: "about", label: { en: "Picture", ar: "الصورة" }, ratio: [16, 9] },
  { path: "about.values", kind: "list", group: "about", label: { en: "What you stand for", ar: "اللي بتؤمن بيه" }, max: BOUNDS.values, itemTitle: "title" },
  { path: "about.values[].title", kind: "text", group: "about", label: { en: "Title", ar: "العنوان" }, max: BOUNDS.title },
  { path: "about.values[].text", kind: "text", group: "about", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  title("contact.title", "contact"),
  { path: "contact.text", kind: "longText", group: "contact", label: { en: "Text", ar: "النص" }, max: BOUNDS.text },

  title("notFound.title", "notFound"),
  { path: "notFound.text", kind: "text", group: "notFound", label: { en: "Text", ar: "النص" }, max: BOUNDS.line },

  ...siteFields,
];
