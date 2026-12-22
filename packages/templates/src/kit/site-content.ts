import { z } from "zod";
import type { StoreFacts } from "./facts.ts";
import type { Field, FieldGroup, SettingNote } from "./fields.ts";
import { type Language, type Localized, localized } from "./localized.ts";
import { isMenuKey } from "./menu.ts";
import { type PageKey, POLICY_KEYS, type PolicyKey } from "./pages.ts";

/**
 * What every store's site has whatever its template (plan 10, stage 5c): the announcement line,
 * the links to its social pages, its four policies, what its main pages say of themselves in
 * a search result (stage 7), and the order of its menu (`menu.ts`). Every template's settings carry it under
 * `site`, with these fields, groups and notes, so the editor edits it like any other setting; the
 * API keeps it with the store, apart from the template's own settings, so it stays when a store
 * changes its template.
 */
export const SITE_KEY = "site";
export const SITE_BOUNDS = { announcement: 160, policy: 10_000, social: 8, url: 300, seoTitle: 60, seoDescription: 160, menu: 20 } as const;
/** The pages whose title and description in a search result the merchant may write. A policy's are its name and the store's. */
export const SEO_PAGES = ["home", "about", "contact"] as const satisfies readonly PageKey[];
export type SeoPage = (typeof SEO_PAGES)[number];

/** Where a store may be followed. Names of places, shown as written in both languages. */
export const SOCIAL_NETWORKS = ["instagram", "facebook", "tiktok", "x", "youtube", "linkedin", "snapchat", "whatsapp", "telegram", "pinterest"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export const SOCIAL_NAMES: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  x: "X",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  snapchat: "Snapchat",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  pinterest: "Pinterest",
};

/** An address on the web a visitor is sent to: `https` only, with no spaces. */
export const webAddress = z.string().trim().max(SITE_BOUNDS.url).regex(/^https:\/\/[^\s/]+\.[^\s]+$/i);

const socialLink = z.object({ network: z.enum(SOCIAL_NETWORKS), url: webAddress });
export type SocialLink = z.infer<typeof socialLink>;

const policy = () => localized(SITE_BOUNDS.policy);
const seoPage = () => z.object({ title: localized(SITE_BOUNDS.seoTitle), description: localized(SITE_BOUNDS.seoDescription) }).prefault({});

export const siteSchema = z
  .object({
    announcement: z.object({ show: z.boolean().default(false), text: localized(SITE_BOUNDS.announcement) }).prefault({}),
    social: z.array(socialLink).max(SITE_BOUNDS.social).default([]),
    /** Each policy's text. Empty until the merchant writes it; a store is not published while one is. */
    policies: z.object({ returns: policy(), shipping: policy(), privacy: policy(), terms: policy() }).prefault({}),
    /** Empty: the page's name and the store's, and what the store sells from its brief. */
    seo: z.object({ home: seoPage(), about: seoPage(), contact: seoPage() }).prefault({}),
    /** The menu's entries in the merchant's order (`orderMenu`). Empty: the menu's own order. */
    menu: z.array(z.string().refine(isMenuKey)).max(SITE_BOUNDS.menu).default([]),
  })
  .prefault({});
export type SiteContent = z.infer<typeof siteSchema>;
/** What every template's settings hold beside its own. */
export interface WithSite {
  site: SiteContent;
}

/** Stored content as it is read now: what the schema does not take is the defaults, never an error. */
export function readSiteContent(stored: unknown): SiteContent {
  const parsed = siteSchema.safeParse(stored ?? {});
  return parsed.success ? parsed.data : siteSchema.parse({});
}

/**
 * The policies a store has not written in its default language (plan 10, stage 5: a store cannot
 * be published while one is empty). The other language falls back to the default one, so it is
 * not asked for.
 */
export const missingPolicies = (site: SiteContent, defaultLanguage: Language): PolicyKey[] => POLICY_KEYS.filter((key) => site.policies[key][defaultLanguage].trim() === "");

const HANDLE = /^@?([A-Za-z0-9._]{1,50})$/;
const FROM_HANDLE: Partial<Record<string, (name: string) => string>> = {
  instagram: (name) => `https://www.instagram.com/${name}`,
  facebook: (name) => `https://www.facebook.com/${name}`,
  tiktok: (name) => `https://www.tiktok.com/@${name}`,
};
const NETWORK_OF: Partial<Record<string, SocialNetwork>> = { instagram: "instagram", facebook: "facebook", tiktok: "tiktok", linkedin: "linkedin", whatsapp_business: "whatsapp" };

/**
 * Links the store could add from where the brief says the business is found: a channel whose
 * handle is an address, or a name on a network whose addresses are made from names. Only those
 * not listed yet. Offered, never added by themselves.
 */
export function socialOffers(channels: StoreFacts["channels"], listed: readonly SocialLink[]): SocialLink[] {
  const offers: SocialLink[] = [];
  for (const { channel, handle } of channels) {
    const network = NETWORK_OF[channel];
    if (!network || listed.some((link) => link.network === network) || offers.some((link) => link.network === network)) continue;
    const text = handle.trim();
    const digits = text.replace(/[\s()+-]/g, "");
    const name = HANDLE.exec(text)?.[1];
    const url = webAddress.safeParse(text).success ? text : network === "whatsapp" && /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}` : name && FROM_HANDLE[channel] ? FROM_HANDLE[channel](name) : null;
    if (url) offers.push({ network, url });
  }
  return offers;
}

const POLICY_LABELS: Record<PolicyKey, Localized> = {
  returns: { en: "Returns and refunds", ar: "الاسترجاع واسترداد الفلوس" },
  shipping: { en: "Shipping and delivery", ar: "الشحن والتوصيل" },
  privacy: { en: "Privacy policy", ar: "سياسة الخصوصية" },
  terms: { en: "Terms of sale", ar: "شروط البيع" },
};

/** The groups these settings are edited in, after a template's own. */
export const siteGroups: FieldGroup[] = [
  { key: "menu", label: { en: "Menu", ar: "القايمة" } },
  { key: "announcement", label: { en: "Announcement and social links", ar: "الإعلان وروابط التواصل" } },
  { key: "policies", label: { en: "Policies", ar: "السياسات" }, page: "returns" },
  { key: "search", label: { en: "Search results and shared links", ar: "نتايج البحث والروابط اللي بتتشارك" } },
];

const SEO_PAGE_LABELS: Record<SeoPage, Localized> = {
  home: { en: "Home page", ar: "الصفحة الرئيسية" },
  about: { en: "About page", ar: "صفحة إحنا مين" },
  contact: { en: "Contact page", ar: "صفحة كلمنا" },
};
const seoFields = (page: SeoPage): Field[] => [
  {
    path: `site.seo.${page}.title`,
    kind: "text",
    group: "search",
    label: { en: `${SEO_PAGE_LABELS[page].en}: title`, ar: `${SEO_PAGE_LABELS[page].ar}: العنوان` },
    hint: { en: "Empty: the page's name and your store's.", ar: "لو فاضي: اسم الصفحة واسم متجرك." },
    max: SITE_BOUNDS.seoTitle,
    seo: { page, part: "title" },
  },
  {
    path: `site.seo.${page}.description`,
    kind: "longText",
    group: "search",
    label: { en: `${SEO_PAGE_LABELS[page].en}: description`, ar: `${SEO_PAGE_LABELS[page].ar}: الوصف` },
    hint: { en: "Empty: what you sell, from your brief.", ar: "لو فاضي: اللي بتبيعه، من ملخص نشاطك." },
    max: SITE_BOUNDS.seoDescription,
    seo: { page, part: "description" },
  },
];

export const siteFields: Field[] = [
  {
    path: "site.menu",
    kind: "menu",
    group: "menu",
    label: { en: "Order of the menu", ar: "ترتيب القايمة" },
    hint: { en: "Products show once you publish one. A page you put in the menu joins at the end.", ar: "المنتجات بتظهر أول ما تنشر منتج. الصفحة اللي تحطها في القايمة بتيجي في الآخر." },
  },
  { path: "site.announcement.show", kind: "toggle", group: "announcement", label: { en: "Show a line above the header", ar: "اعرض سطر فوق أول الصفحة" } },
  { path: "site.announcement.text", kind: "text", group: "announcement", label: { en: "The line", ar: "السطر" }, max: SITE_BOUNDS.announcement },
  { path: "site.social", kind: "list", group: "announcement", label: { en: "Social links", ar: "روابط التواصل" }, max: SITE_BOUNDS.social, itemTitle: "network", offers: "social" },
  {
    path: "site.social[].network",
    kind: "choice",
    group: "announcement",
    label: { en: "Where", ar: "فين" },
    options: SOCIAL_NETWORKS.map((value) => ({ value, label: { en: SOCIAL_NAMES[value], ar: SOCIAL_NAMES[value] } })),
  },
  { path: "site.social[].url", kind: "url", group: "announcement", label: { en: "Address", ar: "العنوان" }, max: SITE_BOUNDS.url },
  ...POLICY_KEYS.map(
    (key): Field => ({
      path: `site.policies.${key}`,
      kind: "longText",
      group: "policies",
      label: POLICY_LABELS[key],
      hint: { en: "Needed before you publish.", ar: "لازم تتكتب قبل ما تنشر." },
      max: SITE_BOUNDS.policy,
    }),
  ),
  ...SEO_PAGES.flatMap(seoFields),
];

const policyNote = (what: string): SettingNote => ({
  purpose: `The store's ${what}, as its visitors read it.`,
  source: "merchant",
  style: "Never write or change it: it is a legal text only the merchant states. Leave as it is.",
});

export const siteNotes: Record<string, SettingNote> = {
  "site.menu": { purpose: "The order of the store's top menu.", source: "merchant", style: "Leave as it is." },
  "site.announcement.show": { purpose: "Whether a line is shown above the header on every page.", source: "designer", style: "On only when the brief gives something worth saying on every page (where the store delivers, how people pay, a promise it makes); off otherwise." },
  "site.announcement.text": { purpose: "One line above the header: an offer, a delivery note, a sale's dates.", source: "brief", style: "Under 100 characters. Never invent an offer, a price or a date." },
  "site.social": { purpose: "Links to the store's social pages, shown in the footer.", source: "brief", style: "Only the channels the brief lists, each once." },
  "site.social[].network": { purpose: "Which social network the link leads to.", source: "brief", style: "As the brief names it." },
  "site.social[].url": { purpose: "The page's full address.", source: "brief", style: "An https address taken from the brief. Never guess one." },
  "site.policies.returns": policyNote("returns and refunds policy"),
  "site.policies.shipping": policyNote("shipping and delivery policy"),
  "site.policies.privacy": policyNote("privacy policy"),
  "site.policies.terms": policyNote("terms of sale"),
  ...Object.fromEntries(
    SEO_PAGES.flatMap((page): Array<[string, SettingNote]> => [
      [
        `site.seo.${page}.title`,
        { purpose: `The ${page} page's title in a search result and in the browser's tab.`, source: "brief", style: "Under 55 characters. What the page is about, then the brand's name. No slogan, no capitals for effect." },
      ],
      [
        `site.seo.${page}.description`,
        { purpose: `The line under the ${page} page's title in a search result, and with its link when it is shared.`, source: "brief", style: "One or two plain sentences, 120 to 155 characters, saying what a visitor finds on the page. Only facts the brief states." },
      ],
    ]),
  ),
};
