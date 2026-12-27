import { applyChanges, changeableFields, type SettingChanges, valueAt } from "./changes.ts";
import type { Field, SettingNote, VideoPlan } from "./fields.ts";
import type { Language, Localized } from "./localized.ts";
import type { TemplateDefinition } from "./template.ts";

/**
 * What the fill action may write in a template's settings, and how a model's answer becomes
 * changes (plan 10, stage 6). Pure, and the same for every template: a template says which of its
 * settings come from the brief (its notes), and nothing here knows a template.
 *
 * The action writes a text setting, or a list whose items are made of texts, whose note says its
 * value comes from the brief; and a switch, a choice, a colour or a font whose note leaves it to
 * the Web designer (`designer`: which sections show, how one is laid out, the store's look worked
 * out from the brand kit; decided 2026-12-22). A link and whatever a note leaves to the merchant
 * (the policies, the social links, the menu's order, a 3D model, a video) are never written from here. A picture is
 * not written either: `pictureSlots` says where one may be made.
 */
export interface FillText {
  kind: "text" | "longText";
  /** The longest value, the schema's own bound; null when the field names none. */
  max: number | null;
  note: SettingNote;
}
export interface FillTarget extends Omit<FillText, "kind"> {
  path: string;
  kind: "text" | "longText" | "list" | "choice" | "toggle" | "color" | "font";
  group: string;
  /** `choice` and `font`: the values it takes (a font may also be null: the brand kit's). */
  options: string[];
  /** `list`: what each item is made of, by the key it has inside the item. */
  items: Array<FillText & { key: string }>;
}

const isText = (field: Field): field is Field & { kind: "text" | "longText" } => field.kind === "text" || field.kind === "longText";

/** What the caller knows that a template does not: the fonts a store may use (the brand kit's list, `FONT_CHOICES` in the API). Without it, no font is written. */
export interface FillOptions {
  fonts?: readonly string[];
}

/** The settings the action writes, in the template's order. `group`: only that group's. */
export function fillTargets(template: Pick<TemplateDefinition, "fields" | "notes">, group?: string, options: FillOptions = {}): FillTarget[] {
  const fromBrief = (path: string): SettingNote | null => (template.notes[path]?.source === "brief" ? template.notes[path] : null);
  const targets: FillTarget[] = [];
  for (const field of changeableFields(template)) {
    if (group !== undefined && field.group !== group) continue;
    const choice = template.notes[field.path];
    if (choice?.source === "designer" && (field.kind === "toggle" || (field.kind === "choice" && field.options)))
      targets.push({ path: field.path, kind: field.kind, group: field.group, max: null, note: choice, items: [], options: field.options?.map((option) => option.value) ?? [] });
    if (choice?.source === "designer" && field.kind === "color") targets.push({ path: field.path, kind: "color", group: field.group, max: null, note: choice, items: [], options: [] });
    if (choice?.source === "designer" && field.kind === "font" && options.fonts?.length) targets.push({ path: field.path, kind: "font", group: field.group, max: null, note: choice, items: [], options: [...options.fonts] });
    const note = fromBrief(field.path);
    if (!note) continue;
    if (isText(field)) targets.push({ path: field.path, kind: field.kind, group: field.group, max: field.max ?? null, note, items: [], options: [] });
    if (field.kind !== "list") continue;
    const prefix = `${field.path}[].`;
    const parts = template.fields.filter((part) => part.path.startsWith(prefix) && !part.path.slice(prefix.length).includes("."));
    const items = parts.flatMap((part) => {
      const partNote = fromBrief(part.path);
      return isText(part) && partNote ? [{ key: part.path.slice(prefix.length), kind: part.kind, max: part.max ?? null, note: partNote }] : [];
    });
    // A list with anything but texts in its items (a link, a choice) is the merchant's to build.
    if (items.length > 0 && items.length === parts.length) targets.push({ path: field.path, kind: "list", group: field.group, max: field.max ?? null, note, items, options: [] });
  }
  return targets;
}

/** Where a picture may be made for the site: a picture setting of its own (not inside a list) that has a note. */
export interface PictureSlot {
  path: string;
  group: string;
  note: SettingNote;
  /** The shape the template draws it in, as width to height. */
  ratio: readonly [number, number];
}

/** The template's picture settings the Designer makes, in its order: one that is the merchant's own (a photo of the product itself) is never drawn. `group`: only that group's. */
export function pictureSlots(template: Pick<TemplateDefinition, "fields" | "notes">, group?: string): PictureSlot[] {
  return changeableFields(template).flatMap((field) => {
    const note = template.notes[field.path];
    return field.kind === "picture" && note?.source === "brand" && (group === undefined || field.group === group) ? [{ path: field.path, group: field.group, note, ratio: field.ratio ?? [1, 1] }] : [];
  });
}

/** Where a film may be made for the site: a video setting whose note has a plan for it. */
export interface VideoSlot {
  path: string;
  group: string;
  plan: VideoPlan;
}

/** The films the template is drawn around, in its order: what the fill action asks the Videographer for. `group`: only that group's. */
export function videoSlots(template: Pick<TemplateDefinition, "fields" | "notes">, group?: string): VideoSlot[] {
  return changeableFields(template).flatMap((field) => {
    const plan = template.notes[field.path]?.video;
    return field.kind === "video" && plan && (group === undefined || field.group === group) ? [{ path: field.path, group: field.group, plan }] : [];
  });
}

const HEX = /^#[0-9a-f]{6}$/i;
type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const written = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * One text from an answer: what is there now, with each of the store's languages the answer
 * wrote. A language the answer left out, left empty or wrote too long keeps what it had; null
 * when the answer wrote none.
 */
function textFrom(answer: unknown, now: unknown, max: number | null, languages: readonly Language[]): Localized | null {
  if (!isObject(answer)) return null;
  const before = isObject(now) ? now : {};
  const next: Localized = { en: written(before.en), ar: written(before.ar) };
  let wrote = false;
  for (const language of languages) {
    const text = written(answer[language]).trim();
    if (text === "" || (max !== null && text.length > max)) continue;
    next[language] = text;
    wrote = true;
  }
  return wrote ? next : null;
}

function listFrom(answer: unknown, target: FillTarget, languages: readonly Language[]): Json[] | null {
  if (!Array.isArray(answer)) return null;
  const usable = answer.flatMap((item) => {
    if (!isObject(item)) return [];
    const texts = target.items.map((part) => [part.key, textFrom(item[part.key], null, part.max, languages)] as const);
    // An item with nothing usable in it is left out; a part it lacks is empty.
    return texts.some(([, text]) => text !== null) ? [Object.fromEntries(texts.map(([key, text]) => [key, text ?? { en: "", ar: "" }]))] : [];
  });
  const items = usable.slice(0, target.max ?? usable.length);
  return items.length > 0 ? items : null;
}

/**
 * The changes an answer makes to the settings: `{ "<path>": value }` for each target the answer
 * wrote something usable for. The answer is never trusted: only the targets are read, each value
 * is rebuilt from its texts, and one the template's schema refuses is left as it was. Nothing is
 * written in a language the store does not have.
 */
export function readFill<S>(template: TemplateDefinition<S>, targets: readonly FillTarget[], answer: unknown, settings: S, languages: readonly Language[]): SettingChanges {
  const changes: SettingChanges = {};
  if (!isObject(answer)) return changes;
  for (const target of targets) {
    if (!Object.hasOwn(answer, target.path)) continue;
    const said = answer[target.path];
    const value =
      target.kind === "list"
        ? listFrom(said, target, languages)
        : target.kind === "toggle"
          ? typeof said === "boolean" ? said : null
          : target.kind === "choice"
            ? typeof said === "string" && target.options.includes(said) ? said : null
            : target.kind === "color"
              ? said === null || (typeof said === "string" && HEX.test(said.trim())) ? (said === null ? null : said.trim().toUpperCase()) : undefined
              : target.kind === "font"
                ? said === null || (typeof said === "string" && target.options.includes(said)) ? said : undefined
                : textFrom(said, valueAt(settings, target.path), target.max, languages);
    // A colour or a font may be null: the brand kit's own. Anything else unusable is left as it was.
    if (value === undefined || (value === null && target.kind !== "color" && target.kind !== "font")) continue;
    if ("settings" in applyChanges(template, settings, { [target.path]: value })) changes[target.path] = value;
  }
  return changes;
}
