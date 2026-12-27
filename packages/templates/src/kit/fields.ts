import type { Localized } from "./localized.ts";
import type { PageKey } from "./pages.ts";
import type { PreviewPlace } from "./preview-messages.ts";

/**
 * What the dashboard's editor needs to draw one setting (plan 10, stage 5, "The editor is
 * generic"): the editor knows this fixed list of input kinds and nothing about any template. A
 * template that needs a new kind adds it here, never in its own folder.
 */
export const FIELD_KINDS = ["text", "longText", "picture", "model", "video", "color", "font", "choice", "toggle", "link", "url", "list", "menu"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export interface Field {
  /** Where the setting is in the template's settings: `home.hero.title`. Inside a list's item: `home.highlights.items[].title`. */
  path: string;
  kind: FieldKind;
  /** The group the editor shows it in; one group is open at a time. */
  group: string;
  label: Localized;
  hint?: Localized;
  /** `choice`: its values with their labels, in order. */
  options?: Array<{ value: string; label: Localized }>;
  /** `text`, `longText`: the longest value, the schema's own bound. `list`: the most items. */
  max?: number;
  /** `list`: the item's field (by its path's last part) whose value names the item's summary row. */
  itemTitle?: string;
  /** `picture`: the shape the template draws it in, as width to height. A picture made for the setting is made in it. `model`: a 3D model of the workspace (a GLB file the team made), drawn by the kit's viewer. `video`: a video of the workspace (one the team made), chosen by the merchant and drawn by the kit's `StoreVideo`; it names no shape. */
  ratio?: readonly [number, number];
  /**
   * The setting is what a page says of itself to a search engine and to whoever its link is
   * shared with (plan 10 shared rules, section 8): its title or its description. The platform
   * finds it by this mark and builds the tags itself; a template draws it nowhere.
   */
  seo?: { page: PageKey; part: "title" | "description" };
  /** `list`: items the editor may offer to add, worked out from the store's facts (`social`: from where the brief says it is found). */
  offers?: "social";
}

export interface FieldGroup {
  key: string;
  label: Localized;
  /** The page this group's settings show on, so the preview can go there when the group is opened. None: every page. */
  page?: PreviewPlace;
}

/**
 * What the fill action (stage 6) is told about one setting: what it is for, where its value
 * should come from, and how it should read. Written for a model, in English.
 */
export interface SettingNote {
  purpose: string;
  /**
   * Where the value comes from: the brief, the brand kit, the catalog, or the merchant only.
   * `designer`: a choice of layout the Web designer makes when it drafts the site (which sections
   * show, how one is laid out); the merchant changes it like any setting.
   */
  source: "brief" | "brand" | "catalog" | "merchant" | "designer";
  /** Tone and length, for a text. */
  style?: string;
  /** A `video` setting the template is drawn around: the film the Videographer makes for it, from the product's own photos. The fill action orders it and the editor's ask starts from it. */
  video?: VideoPlan;
}

/** The bounds of a plan, the API's own for a storyboard (a scene's line, its product scenes, its note): held by `templates.test.ts`, so a plan is never cut. */
export const VIDEO_PLAN_BOUNDS = { scenes: 3, scene: 200, note: 300 } as const;

/**
 * What the Videographer is told to make for a video setting (docs/features/videos.md, "A film
 * played by the scroll"). Written for a model, in English, and only what is this template's: how a
 * film of its kind is made well, and that the product is never changed or invented, is told to the
 * role by the API with every one.
 */
export interface VideoPlan {
  shape: "tall" | "square" | "wide";
  /** The page plays it by its scroll: `scenes` are the key moments of one unbroken shot. */
  scroll: boolean;
  /** Each scene, or moment, in order: what is seen, in words that hold for any product. */
  scenes: string[];
  /** The picture setting shown in the film's place while there is none: a photo of the product itself, picked by the person or its own first one, never drawn. */
  still?: string;
  /** What holds for the whole film: where it is shown, and where the page writes over it. */
  note: string;
}
