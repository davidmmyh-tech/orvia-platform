import type { BusinessContact } from "@orvistra/templates";
import type { BrandColorRole } from "@/generated/prisma/enums";
import { BRAND_CAPS, type BrandFacts, colorsForBrief } from "@/modules/core/brand/brand.module";
import { contactLines } from "./business-details-rules";
import type { BriefCategory, BriefChannel, BriefDialect, BriefEmoji, BriefGoal, BriefProductFacts, BriefSeason, BriefSections, BriefSellsVia, BriefTone } from "./brief-rules";

/**
 * Turns a brief into the one compact block that goes first in every agent call
 * (docs/features/workspace-brief.md, Use). Pure and deterministic: fixed order, fixed labels, no
 * dates and no ids, so the same brief always gives the same text and the provider's cache can hit.
 * Labelled in the content's language (Arabic only when the content is Arabic only).
 */

/** Products written into the block: key ones first. The rest are counted, not listed. */
export const COMPILED_PRODUCTS = 8;

type Lang = "en" | "ar";

interface Labels {
  title: string;
  name: string;
  business: string;
  category: string;
  sellsVia: string;
  customersIn: string;
  sendTo: string;
  contact: string;
  audience: string;
  why: string;
  language: string;
  languages: Record<"en" | "ar" | "both", string>;
  dialect: (name: string) => string;
  voice: string;
  use: string;
  avoid: string;
  emoji: string;
  sample: string;
  products: string;
  key: string;
  different: string;
  price: string;
  more: (count: number) => string;
  goal: string;
  seasons: string;
  channels: string;
  never: string;
  competitors: string;
  difference: string;
  categories: Record<BriefCategory, string>;
  places: Record<BriefSellsVia, string>;
  dialects: Record<BriefDialect, string>;
  tones: Record<BriefTone, string>;
  emojiUse: Record<BriefEmoji, string>;
  goals: Record<BriefGoal, string>;
  seasonNames: Record<BriefSeason, string>;
  channelNames: Record<BriefChannel, string>;
  colors: string;
  colorRoles: Record<BrandColorRole, string>;
  fonts: string;
  headings: string;
  body: string;
  comma: string;
}

const LABELS: Record<Lang, Labels> = {
  en: {
    title: "BRAND BRIEF",
    name: "Brand name",
    business: "Business",
    category: "Category",
    sellsVia: "Sells through",
    customersIn: "Customers are in",
    sendTo: "Send people to (where they buy)",
    contact: "Contact (public; the only contact details to state)",
    audience: "Audience",
    why: "Why they buy",
    language: "Content language",
    languages: { en: "English", ar: "Arabic", both: "English and Arabic" },
    dialect: (name) => `${name} dialect`,
    voice: "Voice",
    use: "Words to use",
    avoid: "Words to avoid",
    emoji: "Emoji",
    sample: "Sample of the voice",
    products: "Products and services",
    key: "key",
    different: "Different because",
    price: "Price",
    more: (count) => `and ${count} more, not listed`,
    goal: "Main goal now",
    seasons: "Seasons that matter",
    channels: "Channels",
    never: "Never say",
    competitors: "Competitors",
    difference: "What this business does differently",
    categories: {
      fashion: "fashion",
      beauty: "beauty",
      food_drink: "food and drink",
      home_decor: "home and decor",
      electronics: "electronics",
      health_fitness: "health and fitness",
      education: "education",
      services: "services",
      real_estate: "real estate",
      travel: "travel",
      kids: "kids",
      handmade: "handmade",
      other: "other",
    },
    places: { online_store: "its own online store", social_pages: "social pages", physical_shop: "a physical shop", marketplaces: "marketplaces" },
    dialects: { egyptian: "Egyptian", gulf: "Gulf", levantine: "Levantine", msa: "Modern Standard Arabic" },
    tones: { warm: "warm", playful: "playful", premium: "premium", direct: "direct", expert: "expert", calm: "calm", bold: "bold", friendly: "friendly" },
    emojiUse: { none: "none", few: "a few", freely: "freely" },
    goals: { sales: "sales", awareness: "awareness", launch: "a launch", leads: "leads", returning_customers: "bringing customers back" },
    seasonNames: { ramadan: "Ramadan", eid: "Eid", valentines: "Valentine's", black_friday: "Black Friday", white_friday: "White Friday", back_to_school: "back to school" },
    channelNames: { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn", website: "Website", whatsapp_business: "WhatsApp Business", other: "Other" },
    colors: "Brand colours",
    colorRoles: { main: "main", accent: "accent", background: "background", text: "text", other: "other" },
    fonts: "Fonts",
    headings: "headings",
    body: "body",
    comma: ", ",
  },
  ar: {
    title: "ملخص العلامة",
    name: "اسم العلامة",
    business: "النشاط",
    category: "الفئة",
    sellsVia: "قنوات البيع",
    customersIn: "أماكن العملاء",
    sendTo: "وجّه الناس إلى (حيث يشترون)",
    contact: "التواصل (معلن؛ دي بس بيانات التواصل اللي تتقال)",
    audience: "الجمهور",
    why: "سبب الشراء",
    language: "لغة المحتوى",
    languages: { en: "الإنجليزية", ar: "العربية", both: "الإنجليزية والعربية" },
    dialect: (name) => `اللهجة: ${name}`,
    voice: "النبرة",
    use: "كلمات تُستخدم",
    avoid: "كلمات تُتجنب",
    emoji: "الرموز التعبيرية",
    sample: "نموذج من الأسلوب",
    products: "المنتجات والخدمات",
    key: "أساسي",
    different: "ما يميزه",
    price: "السعر",
    more: (count) => `و${count} أخرى غير مذكورة`,
    goal: "الهدف الرئيسي الآن",
    seasons: "المواسم المهمة",
    channels: "القنوات",
    never: "لا تقل أبدًا",
    competitors: "المنافسون",
    difference: "ما يميز هذا النشاط",
    categories: {
      fashion: "أزياء",
      beauty: "تجميل",
      food_drink: "أطعمة ومشروبات",
      home_decor: "منزل وديكور",
      electronics: "إلكترونيات",
      health_fitness: "صحة ولياقة",
      education: "تعليم",
      services: "خدمات",
      real_estate: "عقارات",
      travel: "سفر",
      kids: "أطفال",
      handmade: "صناعة يدوية",
      other: "أخرى",
    },
    places: { online_store: "متجر إلكتروني خاص", social_pages: "صفحات التواصل", physical_shop: "متجر فعلي", marketplaces: "منصات البيع" },
    dialects: { egyptian: "المصرية", gulf: "الخليجية", levantine: "الشامية", msa: "العربية الفصحى" },
    tones: { warm: "دافئة", playful: "مرحة", premium: "فاخرة", direct: "مباشرة", expert: "خبيرة", calm: "هادئة", bold: "جريئة", friendly: "ودودة" },
    emojiUse: { none: "بدون", few: "قليل", freely: "بحرية" },
    goals: { sales: "المبيعات", awareness: "التعريف بالعلامة", launch: "إطلاق", leads: "عملاء محتملون", returning_customers: "استعادة العملاء" },
    seasonNames: { ramadan: "رمضان", eid: "العيد", valentines: "عيد الحب", black_friday: "الجمعة السوداء", white_friday: "الجمعة البيضاء", back_to_school: "العودة للمدارس" },
    channelNames: { instagram: "إنستغرام", facebook: "فيسبوك", tiktok: "تيك توك", linkedin: "لينكد إن", website: "الموقع", whatsapp_business: "واتساب للأعمال", other: "أخرى" },
    colors: "ألوان العلامة",
    colorRoles: { main: "أساسي", accent: "مميز", background: "خلفية", text: "نص", other: "آخر" },
    fonts: "الخطوط",
    headings: "العناوين",
    body: "النص",
    comma: "، ",
  },
};

/** Roughly four characters a token, as the cost rules count. */
export const estimateBriefTokens = (text: string): number => Math.ceil(text.length / 4);

/** Key products first; inside each group, the order given (oldest first). */
function ordered(products: readonly BriefProductFacts[]): BriefProductFacts[] {
  return [...products.filter((p) => p.isKey), ...products.filter((p) => !p.isKey)];
}

/** `name`: the brand's name (`brandNameOf`). It goes first, so the team always knows who it works for. */
export function compileBrief(sections: BriefSections, products: readonly BriefProductFacts[], brand?: BrandFacts, name?: string, contact?: BusinessContact | null): string {
  const lang: Lang = sections.audience?.language === "ar" ? "ar" : "en";
  const l = LABELS[lang];
  const lines: string[] = [l.title];
  const line = (label: string, value: string | null | undefined) => {
    if (value) lines.push(`${label}: ${value}`);
  };
  const list = (values: readonly string[]) => (values.length > 0 ? values.join(l.comma) : null);

  line(l.name, name);
  const { business, audience, voice, goals, channels, rules } = sections;
  if (business) {
    line(l.business, business.offer);
    line(l.category, l.categories[business.category]);
    line(l.sellsVia, list(business.sellsVia.map((place) => l.places[place])));
    line(l.customersIn, business.customersIn);
    if (business.sendTo) line(l.sendTo, business.sendTo);
  }
  if (audience) {
    line(l.audience, audience.who);
    line(l.why, audience.why);
    const language = l.languages[audience.language];
    line(l.language, audience.dialect ? `${language} (${l.dialect(l.dialects[audience.dialect])})` : language);
  }
  if (voice) {
    line(l.voice, list(voice.tones.map((tone) => l.tones[tone])));
    line(l.use, list(voice.wordsToUse));
    line(l.avoid, list(voice.wordsToAvoid));
    line(l.emoji, l.emojiUse[voice.emoji]);
    line(l.sample, voice.sample ? `"${voice.sample}"` : null);
  }
  if (products.length > 0) {
    lines.push(`${l.products}:`);
    const all = ordered(products);
    for (const product of all.slice(0, COMPILED_PRODUCTS)) {
      // A key product carries everything; the others their name and description, to keep the block short.
      const parts = [product.description];
      if (product.isKey) {
        parts.push(`${l.different}: ${product.difference}`);
        if (product.priceRange) parts.push(`${l.price}: ${product.priceRange}`);
      }
      lines.push(`- ${product.name}${product.isKey ? ` (${l.key})` : ""}: ${parts.join(". ")}`);
    }
    if (all.length > COMPILED_PRODUCTS) lines.push(`- ${l.more(all.length - COMPILED_PRODUCTS)}`);
  }
  if (goals) {
    line(l.goal, l.goals[goals.mainGoal]);
    line(l.seasons, list([...goals.seasons.map((season) => l.seasonNames[season]), ...(goals.ownDates ? [goals.ownDates] : [])]));
  }
  if (channels) line(l.channels, list(channels.items.map((item) => `${l.channelNames[item.channel]} ${item.handle}`)));
  if (rules) {
    line(l.never, rules.neverSay.length > 0 ? rules.neverSay.join("; ") : null);
    line(l.competitors, rules.competitors);
    line(l.difference, rules.difference);
  }
  if (brand) {
    // Only colours with a role, and at most a dozen: a long palette must not raise every call's cost.
    const colors = colorsForBrief(brand.colors);
    const listed = colors.slice(0, BRAND_CAPS.compiledColors).map((color) => `${l.colorRoles[color.role]} ${color.hex}${color.name ? ` (${color.name})` : ""}`);
    if (colors.length > BRAND_CAPS.compiledColors) listed.push(l.more(colors.length - BRAND_CAPS.compiledColors));
    line(l.colors, list(listed));
    const fonts = [brand.headingFont && `${l.headings} ${brand.headingFont}`, brand.bodyFont && `${l.body} ${brand.bodyFont}`].filter((font): font is string => Boolean(font));
    line(l.fonts, list(fonts));
  }
  // How the business is reached, only what it lets the public know (business-details.md): the one contact the team may state.
  const reach = contact ? contactLines(contact, lang) : [];
  if (reach.length > 0) lines.push(`${l.contact}:`, ...reach.map((each) => `- ${each}`));
  return lines.join("\n");
}
