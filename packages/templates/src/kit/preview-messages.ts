import { isCatalogPage, isPlatformPage, type ShownPage } from "./catalog.ts";
import type { PictureFacts, VideoFacts } from "./facts.ts";
import { type Language, LANGUAGES } from "./localized.ts";
import { PAGE_KEYS, type PageKey } from "./pages.ts";

/**
 * What the dashboard's editor and a store's preview say to each other (plan 10, stage 5, "Editing
 * is instant"): the preview is the store's real page in a frame, and it draws changed settings in
 * place when the editor sends them. Messages between windows, so each side checks the other's
 * origin and the message's shape before it believes anything; settings are read again through
 * the template's schema by whoever receives them.
 */
export const EDITOR_SOURCE = "orvistra-editor";
export const PREVIEW_SOURCE = "orvistra-preview";

/** Editor to preview: the settings as they are now in the editor, saved or not, and the pictures, 3D models and videos they may show. */
export interface SettingsMessage {
  source: typeof EDITOR_SOURCE;
  type: "settings";
  template: string;
  version: number;
  settings: unknown;
  pictures: Record<string, PictureFacts>;
  /** The 3D models they may show, by file id. An editor that sends none leaves the preview's own. */
  models?: string[];
  /** The videos they may show, by file id. An editor that sends none leaves the preview's own. */
  videos?: Record<string, VideoFacts>;
}

/**
 * The pages a preview can be asked to show (docs/features/sites/editor.md, "Every page"): the
 * store's own, one of each of the catalog's (the list, a category, a product, the search), the
 * cart and the checkout, and "not found". Which of them a store has is the preview's to say
 * (`ReadyMessage.places`): the editor knows no template.
 */
export const PREVIEW_PLACES = [...PAGE_KEYS, "products", "category", "product", "search", "cart", "checkout", "notFound"] as const;
export type PreviewPlace = (typeof PREVIEW_PLACES)[number];
export const isPreviewPlace = (value: unknown): value is PreviewPlace => typeof value === "string" && (PREVIEW_PLACES as readonly string[]).includes(value);

/** Editor to preview: show this page (the person picked it, or opened the group that edits it), or this language of it (they chose which text to edit). One of the two at least. */
export interface ShowMessage {
  source: typeof EDITOR_SOURCE;
  type: "show";
  page?: PreviewPlace;
  language?: Language;
}

/** Preview to editor: a page has loaded and can draw settings; which page it is, and the pages this preview can show. */
export interface ReadyMessage {
  source: typeof PREVIEW_SOURCE;
  type: "ready";
  page: ShownPage;
  language: Language;
  places: PreviewPlace[];
}

export type EditorMessage = SettingsMessage | ShowMessage;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isPage = (value: unknown): value is PageKey => typeof value === "string" && (PAGE_KEYS as readonly string[]).includes(value);
const isLanguage = (value: unknown): value is Language => typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);

/** A file's id and nothing else: it is written into a picture's address. */
const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isPictures = (value: unknown): value is Record<string, PictureFacts> =>
  isObject(value) &&
  Object.keys(value).every((id) => FILE_ID.test(id)) &&
  Object.values(value).every((item) => isObject(item) && [item.width, item.height].every((side) => side === null || (typeof side === "number" && Number.isFinite(side) && side > 0)));

const isSize = (side: unknown): side is number => typeof side === "number" && Number.isFinite(side) && side > 0;
/** A video's facts as a page draws them: its size and length, and its poster's size. A public copy is never named by a message. */
const readVideos = (value: unknown): Record<string, VideoFacts> | undefined => {
  if (!isObject(value)) return undefined;
  const videos: Record<string, VideoFacts> = {};
  for (const [id, item] of Object.entries(value)) {
    if (!FILE_ID.test(id) || !isObject(item) || !isSize(item.width) || !isSize(item.height) || !isSize(item.durationMs)) continue;
    const poster = isObject(item.poster) ? { width: isSize(item.poster.width) ? item.poster.width : null, height: isSize(item.poster.height) ? item.poster.height : null } : null;
    videos[id] = { width: item.width, height: item.height, durationMs: item.durationMs, ...(item.sound === true ? { sound: true } : {}), poster };
  }
  return videos;
};

/** A message from the editor, or null for anything else a window may be sent. */
export function readEditorMessage(data: unknown): EditorMessage | null {
  if (!isObject(data) || data.source !== EDITOR_SOURCE) return null;
  if (data.type === "show") {
    const page = isPreviewPlace(data.page) ? data.page : undefined;
    const language = isLanguage(data.language) ? data.language : undefined;
    return page || language ? { source: EDITOR_SOURCE, type: "show", ...(page ? { page } : {}), ...(language ? { language } : {}) } : null;
  }
  if (data.type !== "settings" || typeof data.template !== "string" || typeof data.version !== "number" || !isPictures(data.pictures)) return null;
  const models = Array.isArray(data.models) ? data.models.filter((id): id is string => typeof id === "string" && FILE_ID.test(id)) : undefined;
  const videos = readVideos(data.videos);
  return { source: EDITOR_SOURCE, type: "settings", template: data.template, version: data.version, settings: data.settings, pictures: data.pictures, ...(models ? { models } : {}), ...(videos ? { videos } : {}) };
}

/** A message from a preview, or null. */
export function readPreviewMessage(data: unknown): ReadyMessage | null {
  if (!isObject(data) || data.source !== PREVIEW_SOURCE || data.type !== "ready") return null;
  if (!(data.page === "notFound" || data.page === "custom" || isPage(data.page) || isCatalogPage(data.page) || isPlatformPage(data.page)) || !isLanguage(data.language)) return null;
  // An older preview says no places: the editor then offers none.
  const places = Array.isArray(data.places) ? PREVIEW_PLACES.filter((place) => (data.places as unknown[]).includes(place)) : [];
  return { source: PREVIEW_SOURCE, type: "ready", page: data.page, language: data.language, places };
}
