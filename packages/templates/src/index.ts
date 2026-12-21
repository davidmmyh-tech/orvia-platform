import { essential } from "./essential/index.ts";
import { shelf } from "./shelf/index.ts";
import type { TemplateDefinition } from "./kit/template.ts";

/**
 * Store templates (plan 10, part B): each one's settings schema, editor fields and AI notes, and
 * what the platform hands every template. No markup here: that is `@orvistra/templates/view`, which
 * only the stores app loads. The API checks settings with this, the dashboard draws its editor
 * from it.
 */
export { COLOR_ROLES, type ColorRole, type PictureFacts, type StoreFacts } from "./kit/facts.ts";
export { FIELD_KINDS, type Field, type FieldGroup, type FieldKind, type SettingNote } from "./kit/fields.ts";
export { directionOf, EMPTY, type Language, languagePrefix, LANGUAGES, type Localized, localized, splitLanguage, textIn } from "./kit/localized.ts";
export { clipText, type PageSeo, seoOf } from "./kit/seo.ts";
export { isEmptyRichText, isRichLink, picturesInRichText, readRichText, RICH_TEXT_BOUNDS, RICH_TEXT_RULES, type RichBlock, type RichInline, type RichMark, type RichText, type RichTextRule, richTextOf } from "./kit/rich-text.ts";
export { customPagePath, customSlugOf, isPageBlock, isPageTag, PAGE_BOUNDS, PAGE_NAME_PREFIX, PAGE_SCOPE, PAGE_TAGS, type PageBlock, pageBlockKey, pageBlockSchema, type PageBody, type PageElement, type PageNode, type PageTag, picturesInPage } from "./kit/page-tree.ts";
export { missingPolicies, readSiteContent, SEO_PAGES, type SeoPage, SITE_BOUNDS, SITE_KEY, type SiteContent, siteSchema, type SocialLink, SOCIAL_NAMES, SOCIAL_NETWORKS, type SocialNetwork, socialOffers, type WithSite } from "./kit/site-content.ts";
export { catalogPath, type CatalogPage, CATALOG_PAGES, type CatalogRoute, catalogRouteOf, formatMoney, isCatalogPage, LIST_PARAMS, LIST_SORTS, type ListSort, PRODUCTS_PATH, SEARCH_PATH, type ShownPage, VARIANT_PARAM } from "./kit/catalog.ts";
export { type AddressInput, type AddressProblem, CHECKOUT_BOUNDS, OTHER_AREA, ORDER_PAGE_PATH, orderPageAddress, phoneOf, type PlacedAddress, placesOf, readAddress, type Shopper, type ShopperInput, shopperSchema } from "./kit/checkout.ts";
export { VISIT_PAGES, type VisitPage } from "./kit/visits.ts";
export { isLinkCode, LINK_CODE_LENGTH, LINK_PARAM, readTouch, type Touch, TOUCH_DAYS, TOUCH_SECONDS, trackedUrl, writeTouch } from "./kit/touch.ts";
export { storeTimeZone } from "./kit/time-zone.ts";
export { EGYPT_GOVERNORATES, type Governorate, type Place } from "./kit/places-eg.ts";
export { isPolicy, type Link, LINK_URL_MAX, linkSchema, PAGE_KEYS, type PageKey, pageOfPath, pagePath, POLICY_KEYS, type PolicyKey, toPage } from "./kit/pages.ts";
export { carriedSettings } from "./kit/carry.ts";
export { defaultSettings, readSettings, settingPaths, type PageSection, type TemplateDefinition } from "./kit/template.ts";
export { applyChanges, CHANGE_RULES, type ChangeProblem, type ChangeRule, changeableFields, changesBetween, type SettingChanges, valueAt, withValue } from "./kit/changes.ts";
export { type FillTarget, fillTargets, type PictureSlot, pictureSlots, type FillText, readFill } from "./kit/fill.ts";
export { EDITOR_SOURCE, type EditorMessage, PREVIEW_SOURCE, readEditorMessage, readPreviewMessage, type ReadyMessage, type SettingsMessage, type ShowMessage } from "./kit/preview-messages.ts";
export { contrast, CORNERS, type Corners, HEX, luminance, NEUTRAL, readableOn, type ResolvedTheme, resolveTheme, THEME_CHECK_RULES, type ThemeCheckRule, themeChecks, type ThemeSettings, themeSchema, themeVars } from "./kit/theme.ts";
export { essential } from "./essential/index.ts";
export type { EssentialSettings } from "./essential/schema.ts";
export { shelf } from "./shelf/index.ts";
export type { ShelfSettings } from "./shelf/schema.ts";

/**
 * Every template, by its key, in the order a person choosing one sees them. What a template must
 * have to be here is what its type asks for and what `templates.test.ts` and
 * `every-template.test.tsx` check of each: a field and a note for every setting, every page of the
 * platform drawn in both languages with one main heading, and a custom page's classes all styled.
 */
export const templates = { essential, shelf } as const;
export type TemplateKey = keyof typeof templates;
/** The template a store has until its owner chooses another. */
export const DEFAULT_TEMPLATE: TemplateKey = "essential";
export const isTemplateKey = (value: string): value is TemplateKey => Object.hasOwn(templates, value);

/** Every picture a template's settings name, whatever their shape: a file's id wherever a `picture` field is. */
export function picturesIn(template: Pick<TemplateDefinition, "fields">, settings: unknown): string[] {
  const found = new Set<string>();
  for (const field of template.fields) {
    if (field.kind !== "picture") continue;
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
