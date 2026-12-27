import { essential } from "./essential/index.ts";
import { horizon } from "./horizon/index.ts";
import { premiere } from "./premiere/index.ts";
import { bazaar } from "./bazaar/index.ts";
import { showcase } from "./showcase/index.ts";
import type { TemplateDefinition } from "./kit/template.ts";

/**
 * Store templates (plan 10, part B): each one's settings schema, editor fields and AI notes, and
 * what the platform hands every template. No markup here: that is `@orvistra/templates/view`, which
 * only the stores app loads. The API checks settings with this, the dashboard draws its editor
 * from it.
 */
export { COLOR_ROLES, type ColorRole, type PictureFacts, type StoreFacts, type VideoFacts } from "./kit/facts.ts";
export { FIELD_KINDS, type Field, type FieldGroup, type FieldKind, type SettingNote, VIDEO_PLAN_BOUNDS, type VideoPlan } from "./kit/fields.ts";
export { directionOf, EMPTY, type Language, languagePrefix, LANGUAGES, type Localized, localized, splitLanguage, textIn } from "./kit/localized.ts";
export { clipText, type PageSeo, seoOf } from "./kit/seo.ts";
export { isEmptyRichText, isRichLink, picturesInRichText, readRichText, RICH_TEXT_BOUNDS, RICH_TEXT_RULES, type RichBlock, type RichInline, type RichMark, type RichText, type RichTextRule, richTextOf } from "./kit/rich-text.ts";
export { customPagePath, customSlugOf, isFileVideo, isPageBlock, isPageTag, PAGE_BOUNDS, PAGE_NAME_PREFIX, PAGE_SCOPE, PAGE_TAGS, type PageBlock, pageBlockKey, pageBlockSchema, type PageBody, type PageElement, type PageNode, type PageTag, picturesInPage, type VideoBlock, videosInPage } from "./kit/page-tree.ts";
export { missingPolicies, readSiteContent, SEO_PAGES, type SeoPage, SITE_BOUNDS, SITE_KEY, type SiteContent, siteSchema, type SocialLink, SOCIAL_NAMES, SOCIAL_NETWORKS, type SocialNetwork, socialOffers, type WithSite } from "./kit/site-content.ts";
export { catalogPath, type CatalogPage, CATALOG_PAGES, type CatalogRoute, catalogRouteOf, formatMoney, isCatalogPage, isPlatformPage, LIST_PARAMS, LIST_SORTS, type ListSort, PLATFORM_PAGES, type PlatformPage, PRODUCTS_PATH, SEARCH_PATH, type ShownPage, VARIANT_PARAM } from "./kit/catalog.ts";
export { type AddressInput, type AddressProblem, CHECKOUT_BOUNDS, OTHER_AREA, ORDER_PAGE_PATH, orderPageAddress, phoneOf, type PlacedAddress, placesOf, readAddress, type Shopper, type ShopperInput, shopperSchema } from "./kit/checkout.ts";
export { customMenuKey, isMenuKey, MENU_PAGES, type MenuKey, type MenuPage, orderMenu } from "./kit/menu.ts";
export { ALL_USES, catalogRouteUsed, describeUses, PRODUCT_OFFERS, usedQuery, type ProductOffer, type TemplateUses } from "./kit/uses.ts";
export { DEMO_PICTURE_FILES, DEMO_PICTURE_VERSION, type DemoPictureKind, demoPictureId, type DemoProduct, demoSettings, egp, type TemplateDemo } from "./kit/demo.ts";
export { VISIT_PAGES, type VisitPage } from "./kit/visits.ts";
export { isLinkCode, LINK_CODE_LENGTH, LINK_PARAM, readTouch, type Touch, TOUCH_DAYS, TOUCH_SECONDS, trackedUrl, writeTouch } from "./kit/touch.ts";
export { storeTimeZone } from "./kit/time-zone.ts";
export { addressLine, areaLine, BUSINESS_BOUNDS, type BusinessAddress, type BusinessContact, type BusinessHours, businessPhoneOf, hasContact, hasHours, type HoursRow, hoursRows, MAP_HOSTS, mapsLinkOf, NO_CONTACT, placesOfAddress, readableNumber, telHref, whatsappHref } from "./kit/business.ts";
export { type ChatHours, chatHoursSchema, DEFAULT_CHAT_HOURS, nextOpening, readChatHours, SPANS_PER_DAY, WEEKDAYS, withinHours } from "./kit/chat-hours.ts";
export { EGYPT_GOVERNORATES, type Governorate, type Place } from "./kit/places-eg.ts";
export { isPolicy, type Link, LINK_URL_MAX, linkSchema, PAGE_KEYS, type PageKey, pageOfPath, pagePath, POLICY_KEYS, type PolicyKey, toPage } from "./kit/pages.ts";
export { carriedSettings } from "./kit/carry.ts";
export { defaultSettings, readSettings, settingPaths, type PageSection, type TemplateDefinition } from "./kit/template.ts";
export { applyChanges, CHANGE_RULES, type ChangeProblem, type ChangeRule, changeableFields, changesBetween, type SettingChanges, valueAt, withValue } from "./kit/changes.ts";
export { type FillTarget, fillTargets, type PictureSlot, pictureSlots, type FillText, readFill, type VideoSlot, videoSlots } from "./kit/fill.ts";
export { EDITOR_SOURCE, type EditorMessage, isPreviewPlace, PREVIEW_PLACES, PREVIEW_SOURCE, type PreviewPlace, readEditorMessage, readPreviewMessage, type ReadyMessage, type SettingsMessage, type ShowMessage } from "./kit/preview-messages.ts";
export { contrast, CORNERS, type Corners, HEX, luminance, NEUTRAL, readableOn, type ResolvedTheme, resolveTheme, THEME_CHECK_RULES, type ThemeCheckRule, themeChecks, type ThemeSettings, themeSchema, themeVars } from "./kit/theme.ts";
export { essential } from "./essential/index.ts";
export type { EssentialSettings } from "./essential/schema.ts";
export { showcase } from "./showcase/index.ts";
export type { ShowcaseSettings } from "./showcase/schema.ts";
export { horizon } from "./horizon/index.ts";
export type { HorizonSettings } from "./horizon/schema.ts";
export { premiere } from "./premiere/index.ts";
export type { PremiereSettings } from "./premiere/schema.ts";

/**
 * Every template, by its key, in the order a person choosing one sees them. What a template must
 * have to be here is what its type asks for and what `templates.test.ts` and
 * `every-template.test.tsx` check of each: a field and a note for every setting, every page of the
 * platform drawn in both languages with one main heading, and a custom page's classes all styled.
 */
export const templates = { essential, showcase, horizon, premiere, bazaar } as const;
export type TemplateKey = keyof typeof templates;
/** The template a store has until its owner chooses another. */
export const DEFAULT_TEMPLATE: TemplateKey = "essential";
export const isTemplateKey = (value: string): value is TemplateKey => Object.hasOwn(templates, value);

/** Whether a template is one made for one merchant (docs/features/sites/custom-designs.md). */
export const isPrivateTemplate = (key: TemplateKey): boolean => (templates[key] as { private?: true }).private === true;

/** The templates anyone may see and choose: every one but those made for one merchant. */
export const publicTemplateKeys = (): TemplateKey[] => (Object.keys(templates) as TemplateKey[]).filter((key) => !isPrivateTemplate(key));

/** Every picture a template's settings name, whatever their shape: a file's id wherever a `picture` field is. */
export const picturesIn = (template: Pick<TemplateDefinition, "fields">, settings: unknown): string[] => filesIn(template, settings, "picture");

/** Every 3D model a template's settings name: a file's id wherever a `model` field is. */
export const modelsIn = (template: Pick<TemplateDefinition, "fields">, settings: unknown): string[] => filesIn(template, settings, "model");

/** Every video a template's settings name: a file's id wherever a `video` field is. */
export const videosIn = (template: Pick<TemplateDefinition, "fields">, settings: unknown): string[] => filesIn(template, settings, "video");

function filesIn(template: Pick<TemplateDefinition, "fields">, settings: unknown, kind: "picture" | "model" | "video"): string[] {
  const found = new Set<string>();
  for (const field of template.fields) {
    if (field.kind !== kind) continue;
    for (const value of valuesAt(settings, field.path.split("."))) if (typeof value === "string" && value) found.add(value);
  }
  return [...found];
}

/** The values at a field's path; `name[]` walks every item of a list. */
function valuesAt(value: unknown, parts: string[]): unknown[] {
  const [part, ...rest] = parts;
  if (part === undefined) return [value];
  if (value === null || typeof value !== "object") return [];
  const each = part.endsWith("[]");
  const child = (value as Record<string, unknown>)[each ? part.slice(0, -2) : part];
  if (!each) return valuesAt(child, rest);
  return Array.isArray(child) ? child.flatMap((item) => valuesAt(item, rest)) : [];
}
