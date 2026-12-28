/**
 * The rules of the Store manager's work (docs/features/commerce/store-manager.md): what it is
 * asked, how its answer is read, and what a draft still lacks. Pure: no database, no clock. The
 * answer is trusted for nothing: every part is rebuilt here within the catalog's own bounds, and a
 * price or a stock number is kept only when the person wrote that very number.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { type RoleId, ROLES } from "@/modules/core/team/team.module";
import {
  ALT_MAX,
  CATALOG_LANGUAGES,
  type CatalogLanguage,
  CATEGORY_NAME_MAX,
  DESCRIPTION_MAX,
  isCatalogSlug,
  isWritten,
  type LocalText,
  MAX_OPTIONS,
  MAX_PICTURES,
  MAX_VALUES,
  MAX_VARIANTS,
  MONEY_MAX,
  OPTION_NAME_MAX,
  SPEC_NAME_MAX,
  SPEC_TEXT_MAX,
  STOCK_MAX,
  tidy,
  TITLE_MAX,
  VALUE_LABEL_MAX,
} from "./catalog-rules";
import type { SpecNow } from "./spec-rules";

/** The role of the team that does the work, and its action's name in the ledger and the AI call records. */
export const DRAFT_ROLE: RoleId = "store";
export const DRAFT_ACTION = "store.product";
export const DRAFT_PRODUCT_QUEUE = "commerce.draft-product";
export interface DraftProductJob {
  draftId: string;
  requestId?: string;
}

/** The most products one request asks for (owner, 2026-12-19): each is its own run and its own charge. */
export const DRAFTS_PER_REQUEST = 5;
/** The longest a person's words about one product, and the longest note with "again". */
export const DRAFT_WORDS_MAX = 2000;
export const DRAFT_NOTE_MAX = 1000;
/** The most pictures the Store manager looks at (owner, 2026-12-19); the rest are only ordered and kept. */
export const DRAFT_PICTURES_READ = 4;
/** The most new specs one draft proposes. */
export const DRAFT_NEW_SPECS = 5;
/** A run waiting or working longer than this is lost (its worker died): it counts as failed. */
export const DRAFT_STUCK_MINUTES = 10;

export const DRAFT_STATUSES = ["queued", "working", "done", "failed"] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];
export const DRAFT_RUNNING: readonly DraftStatus[] = ["queued", "working"];
export const isLostDraft = (status: string, since: Date, now: Date): boolean => (DRAFT_RUNNING as readonly string[]).includes(status) && now.getTime() - since.getTime() > DRAFT_STUCK_MINUTES * 60_000;

/** Why a run failed, as a key the dashboard turns into text: the refusals every AI action answers, then its own. */
export const DRAFT_ERRORS = ["credits_exhausted", "plan_required", "ai_unavailable", "workspace_locked", "nothing_usable", "failed"] as const;
export type DraftError = (typeof DRAFT_ERRORS)[number];
export const draftErrorOf = (code: string | null | undefined): DraftError => ((DRAFT_ERRORS as readonly string[]).includes(code ?? "") ? (code as DraftError) : "failed");

/** What approving a draft does to the catalog: adds a product as a draft, changes one shoppers do not see, or changes one that is on the store. It never publishes. */
export const DRAFT_EFFECTS = ["new_product", "changes_product", "changes_public_product"] as const;
export type DraftEffect = (typeof DRAFT_EFFECTS)[number];
export const draftEffect = (product: { state: string } | null): DraftEffect => (product === null ? "new_product" : product.state === "published" ? "changes_public_product" : "changes_product");

/** What approving does to one number of a product that exists (its price, how many are in stock). `set`: it becomes the drafted one. `fills`: only the variants that have none get it. `kept`: its variants have numbers of their own, which stay: they are changed on the product's page. */
export const DRAFT_NUMBER_EFFECTS = ["set", "fills", "kept"] as const;
export type DraftNumberEffect = (typeof DRAFT_NUMBER_EFFECTS)[number];

/** What became of a draft: it waits (`open`) until the person approves or discards it. */
export const DRAFT_DECISIONS = ["open", "applied", "discarded"] as const;
export type DraftDecision = (typeof DRAFT_DECISIONS)[number];
export const draftDecisionOf = (value: string | null): DraftDecision | null => ((DRAFT_DECISIONS as readonly string[]).includes(value ?? "") ? (value as DraftDecision) : null);

/** The parts of a draft that can be asked for again on their own. */
export const DRAFT_GROUPS = ["texts", "details", "variants", "pictures"] as const;
export type DraftGroup = (typeof DRAFT_GROUPS)[number];

/** What a draft still lacks, for the person to see before approving. */
export const DRAFT_MISSING = ["price", "stock", "picture", "description"] as const;
export type DraftMissing = (typeof DRAFT_MISSING)[number];

export type ProposedSpec =
  | { specId: string; text?: LocalText; number?: number; choiceId?: string }
  /** A spec the store does not have yet: created when the product is approved, unless the person leaves it out by its `key`. */
  | { key: string; name: LocalText; type: "text" | "number"; text?: LocalText; number?: number };

/** A draft as it is kept and shown. Money is whole minor units of the store's currency. */
export interface ProductProposal {
  title: LocalText;
  description: LocalText;
  slug: string | null;
  /** An existing category, a new one to create on approval, or none. */
  category: { id: string } | { name: LocalText } | null;
  specs: ProposedSpec[];
  options: Array<{ name: LocalText; values: LocalText[] }>;
  price: number | null;
  stock: number | null;
  pictures: Array<{ fileId: string; alt: LocalText }>;
}

export const EMPTY_PROPOSAL: ProductProposal = { title: { en: "", ar: "" }, description: { en: "", ar: "" }, slug: null, category: null, specs: [], options: [], price: null, stock: null, pictures: [] };

/** What a run works from. */
export interface DraftContext {
  languages: readonly CatalogLanguage[];
  /** Digits after the point in the store's currency (EGP: 2). */
  minorUnits: number;
  /** Everything the person wrote for this product: the one place a price or a stock number may come from. */
  words: string;
  categories: ReadonlyArray<{ id: string; name: LocalText }>;
  specs: ReadonlyArray<SpecNow & { name: LocalText }>;
  /** The pictures given, in the order given. */
  fileIds: readonly string[];
  /** The product has options already: none are proposed for it. */
  hasOptions: boolean;
}

const DIGITS: Record<string, string> = Object.fromEntries([..."٠١٢٣٤٥٦٧٨٩"].map((digit, value) => [digit, String(value)]).concat([..."۰۱۲۳۴۵۶۷۸۹"].map((digit, value) => [digit, String(value)])));

/**
 * Every number a text states, as plain numbers: Arabic and Persian digits read as their value,
 * "٫" as the decimal point, and a "," or "٬" before exactly three digits as a thousands mark.
 */
export function numbersIn(text: string): Set<number> {
  const plain = text
    .replace(/[٠-٩۰-۹]/g, (digit) => DIGITS[digit] ?? digit)
    .replace(/٫/g, ".")
    .replace(/(?<=\d)[,٬](?=\d{3}(?!\d))/g, "");
  return new Set((plain.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
}

const asNumber = (value: unknown): number | null => {
  const read = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number([...numbersIn(value)][0] ?? Number.NaN) : Number.NaN;
  return Number.isFinite(read) ? read : null;
};

/** A price as the person wrote it, in minor units; null when they wrote no such number, or one the currency cannot hold. */
export function statedPrice(value: unknown, stated: ReadonlySet<number>, minorUnits: number): number | null {
  const price = asNumber(value);
  if (price === null || price <= 0 || !stated.has(price)) return null;
  const minor = Number((price * 10 ** minorUnits).toFixed(6));
  return Number.isInteger(minor) && minor <= MONEY_MAX ? minor : null;
}

/** A stock number as the person wrote it; null when they wrote no such whole number. */
export function statedStock(value: unknown, stated: ReadonlySet<number>): number | null {
  const stock = asNumber(value);
  return stock !== null && Number.isInteger(stock) && stock >= 0 && stock <= STOCK_MAX && stated.has(stock) ? stock : null;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A text in the store's languages only, tidied, each within `max`; a longer one is left out, never cut mid-sentence. */
function textOf(value: unknown, languages: readonly CatalogLanguage[], max: number, keepLines = false): LocalText {
  const text: LocalText = { en: "", ar: "" };
  if (!isObject(value)) return text;
  for (const language of languages) {
    const raw = value[language];
    if (typeof raw !== "string") continue;
    const clean = keepLines ? raw.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : tidy(raw);
    if (clean.length <= max) text[language] = clean;
  }
  return text;
}

const sameName = (a: LocalText, b: LocalText): boolean => CATALOG_LANGUAGES.some((language) => a[language] !== "" && a[language].toLowerCase() === b[language].toLowerCase());

/**
 * The model's answer as a draft. Anything that does not fit is left out and the rest is kept; an
 * id it names must be one it was given.
 */
export function readDraft(answer: unknown, context: DraftContext): ProductProposal {
  const draft: ProductProposal = structuredClone(EMPTY_PROPOSAL);
  if (!isObject(answer)) return draft;
  const { languages } = context;
  draft.title = textOf(answer.title, languages, TITLE_MAX);
  draft.description = textOf(answer.description, languages, DESCRIPTION_MAX, true);
  draft.slug = typeof answer.slug === "string" && isCatalogSlug(answer.slug) ? answer.slug : null;

  const { category: asked } = answer;
  if (isObject(asked)) {
    const existing = context.categories.find((category) => category.id === asked.existing);
    const name = textOf(asked.new, languages, CATEGORY_NAME_MAX);
    // A "new" category the store already has by name is that one.
    const known = existing ?? (isWritten(name) ? context.categories.find((category) => sameName(category.name, name)) : undefined);
    draft.category = known ? { id: known.id } : isWritten(name) ? { name } : null;
  }

  const said = new Set<string>();
  let fresh = 0;
  for (const item of list(answer.specs)) {
    if (!isObject(item)) continue;
    const number = typeof item.number === "number" && Number.isFinite(item.number) && Math.abs(item.number) <= 1e12 ? item.number : undefined;
    const text = textOf(item.text, languages, SPEC_TEXT_MAX);
    const spec = context.specs.find((one) => one.id === item.spec);
    if (spec) {
      if (said.has(spec.id)) continue;
      const value: ProposedSpec | null =
        spec.type === "text" ? (isWritten(text) ? { specId: spec.id, text } : null) : spec.type === "number" ? (number === undefined ? null : { specId: spec.id, number }) : spec.choices.some((choice) => choice.id === item.choice) ? { specId: spec.id, choiceId: String(item.choice) } : null;
      if (value) {
        said.add(spec.id);
        draft.specs.push(value);
      }
      continue;
    }
    const name = textOf(item.new, languages, SPEC_NAME_MAX);
    if (!isWritten(name) || fresh >= DRAFT_NEW_SPECS || context.specs.some((one) => sameName(one.name, name))) continue;
    const type = item.type === "number" ? "number" : "text";
    if (type === "number" ? number === undefined : !isWritten(text)) continue;
    fresh += 1;
    draft.specs.push({ key: `new-${String(fresh)}`, name, type, ...(type === "number" ? { number } : { text }) });
  }

  if (!context.hasOptions) {
    let combinations = 1;
    for (const item of list(answer.options).slice(0, MAX_OPTIONS)) {
      if (!isObject(item)) continue;
      const name = textOf(item.name, languages, OPTION_NAME_MAX);
      const values = list(item.values)
        .map((value) => textOf(value, languages, VALUE_LABEL_MAX))
        .filter(isWritten)
        .filter((value, at, all) => all.findIndex((other) => sameName(other, value)) === at)
        .slice(0, MAX_VALUES);
      // An option needs a name and something to choose between; the whole set stays within what a product takes.
      if (!isWritten(name) || values.length < 2 || combinations * values.length > MAX_VARIANTS) continue;
      combinations *= values.length;
      draft.options.push({ name, values });
    }
  }

  const stated = numbersIn(context.words);
  draft.price = statedPrice(answer.price, stated, context.minorUnits);
  draft.stock = statedStock(answer.stock, stated);

  // The pictures given, in the order asked for (each once), then any it did not place; never one it was not given.
  const given = context.fileIds.slice(0, MAX_PICTURES);
  const alts = new Map<number, LocalText>();
  const order: number[] = [];
  for (const item of list(answer.pictures)) {
    if (!isObject(item) || typeof item.picture !== "number") continue;
    const at = item.picture - 1;
    if (!Number.isInteger(at) || at < 0 || at >= given.length || order.includes(at)) continue;
    order.push(at);
    alts.set(at, textOf(item.alt, languages, ALT_MAX));
  }
  for (let at = 0; at < given.length; at += 1) if (!order.includes(at)) order.push(at);
  draft.pictures = order.map((at) => ({ fileId: given[at]!, alt: alts.get(at) ?? { en: "", ar: "" } }));
  return draft;
}

/** Whether a draft of a new product holds anything worth showing: at least a name. */
export const isUsable = (draft: ProductProposal): boolean => isWritten(draft.title);

/** Whether a draft of a product that exists changes anything of it: that one has its name already, so a price alone is enough. `pictures`: it was asked for with pictures, which are news; its own pictures are not. */
export const changesSomething = (draft: ProductProposal, pictures: boolean): boolean =>
  isWritten(draft.title) || isWritten(draft.description) || draft.category !== null || draft.specs.length > 0 || draft.options.length > 0 || draft.price !== null || draft.stock !== null || (pictures && draft.pictures.length > 0);

/** One number of a product, as a draft of it reads it: what it is now when it is one number for the whole product (`from`), and what approving does to it. A null effect: nothing changes. */
export interface NumberChange {
  from: number | null;
  effect: DraftNumberEffect | null;
}
interface VariantNumbers {
  id: string;
  price: number | null;
  salePrice: number | null;
  stock: number | null;
}
export interface NumbersPlan {
  price: NumberChange;
  stock: NumberChange;
  /** A sale price that is not under the new price any more comes off with it. */
  saleEnds: boolean;
  /** What each variant that changes gets. */
  variants: Array<{ id: string; price?: number; salePrice?: null; stock?: number }>;
}

/** `one`: the number is the whole product's, so the new one takes the place of whatever is there. Else only what is empty is filled. */
function numberChange(to: number | null, now: ReadonlyArray<number | null>, one: boolean): NumberChange & { gets: boolean[] } {
  const own = [...new Set(now.filter((value) => value !== null))];
  const from = one ? (own[0] ?? null) : null;
  const gets = now.map((value) => to !== null && (one ? value !== to : value === null));
  return { from, gets, effect: to === null ? null : gets.includes(true) ? (one ? "set" : "fills") : one ? null : "kept" };
}

/**
 * What the price and the stock number of a draft do to a product that exists. The price is the
 * product's while every variant that has one has the same: the new one is then every variant's.
 * Variants with prices of their own keep them. How many are in stock is a variant's number: it is
 * replaced on a product with one variant, and otherwise given only to those never counted.
 */
export function numbersPlan(draft: Pick<ProductProposal, "price" | "stock">, variants: readonly VariantNumbers[]): NumbersPlan {
  const prices = variants.map((variant) => variant.price);
  const stocks = variants.map((variant) => variant.stock);
  const price = numberChange(draft.price, prices, new Set(prices.filter((value) => value !== null)).size <= 1);
  const stock = numberChange(draft.stock, stocks, stocks.length === 1 || stocks.every((value) => value === null));
  const ends = (variant: VariantNumbers, at: number) => price.gets[at]! && variant.salePrice !== null && variant.salePrice >= draft.price!;
  return {
    price: { from: price.from, effect: price.effect },
    stock: { from: stock.from, effect: stock.effect },
    saleEnds: variants.some(ends),
    variants: variants.flatMap((variant, at) => (price.gets[at] || stock.gets[at] ? [{ id: variant.id, ...(price.gets[at] ? { price: draft.price! } : {}), ...(ends(variant, at) ? { salePrice: null } : {}), ...(stock.gets[at] ? { stock: draft.stock! } : {}) }] : [])),
  };
}

/** Whether approving replaces a price or a stock number the product has: a person always looks at that, also where the Store manager approves by itself. */
export const replacesNumbers = ({ price, stock }: NumbersPlan): boolean => [price, stock].some(({ from, effect }) => effect === "set" && from !== null);

/** A draft with one group taken from a newer answer and everything else as it was. */
export function withGroup(before: ProductProposal, fresh: ProductProposal, group: DraftGroup): ProductProposal {
  if (group === "texts") return { ...before, title: isWritten(fresh.title) ? fresh.title : before.title, description: fresh.description, slug: fresh.slug ?? before.slug };
  if (group === "details") return { ...before, category: fresh.category, specs: fresh.specs };
  if (group === "variants") return { ...before, options: fresh.options, price: fresh.price, stock: fresh.stock };
  return { ...before, pictures: fresh.pictures };
}

/** What the draft still lacks, given what its product already has (nothing, for a new one). */
export function draftMissing(draft: ProductProposal, has: { price: boolean; stock: boolean; pictures: boolean; description: LocalText }, languages: readonly CatalogLanguage[]): DraftMissing[] {
  const missing: DraftMissing[] = [];
  if (draft.price === null && !has.price) missing.push("price");
  if (draft.stock === null && !has.stock) missing.push("stock");
  if (draft.pictures.length === 0 && !has.pictures) missing.push("picture");
  if (languages.some((language) => (draft.description[language] || has.description[language]) === "")) missing.push("description");
  return missing;
}

const LANGUAGE_NAMES: Record<CatalogLanguage, string> = { en: "English", ar: "Arabic" };

const SHAPE = [
  "Answer with one JSON object and nothing else, with these keys. Fill every one that what you were given supports, so the person has as little left to do as possible; leave out only what it does not support:",
  `"title": the product's name, at most ${String(TITLE_MAX)} characters. "description": what it is and what it is for, in plain paragraphs, at most ${String(DESCRIPTION_MAX)} characters. Both are texts.`,
  `"slug": a short address for the product: lowercase Latin letters, digits and hyphens.`,
  `"category": { "existing": "<id>" } for one of the store's categories, or { "new": <text> } when none fits. Always give one: where a product belongs is your call, not a fact to be told.`,
  `"specs": a list of facts about the product. For one of the store's specs: { "spec": "<id>", and "text": <text>, "number": a number, or "choice": "<choice id>" as its kind asks }. For a fact the store has no spec for: { "new": <text, the spec's name>, "type": "text" or "number", and its "text" or "number" }, at most ${String(DRAFT_NEW_SPECS)} new ones. Give one for every fact the person stated or a picture plainly shows (a flavour, a material, a weight or volume, how many in a pack), each once.`,
  `"options": what a shopper chooses between, at most ${String(MAX_OPTIONS)}: [{ "name": <text>, "values": [<text>, …] }]. Whenever the person named the values (sizes, colours, flavours); never from a count alone.`,
  `"price" and "stock": only the numbers the person wrote, exactly as written, with no currency sign. Never work one out, round it, convert it or guess it; if the person gave none, or gave a price in another currency than the store's, leave it out. "stock" is how many there are in all: when they only say how many more came in or were sold, leave it out.`,
  `"pictures": the pictures you were shown, best first: [{ "picture": its number, "alt": <text, what it shows, at most ${String(ALT_MAX)} characters> }].`,
  "Use only what the person said, the brief and what the pictures show. Never invent a material, a size, a benefit, a rating, a guarantee, a delivery time or any other fact, and leave no placeholder: leave the part out instead. Texts are plain: no HTML, no Markdown. Never say a text was written by a machine.",
  "A picture may show something other than the product as it is sold (one item where a pack is sold, another colour or size). Describe the product from the person's words, never from such a picture; its alt says what the picture really shows.",
  "You never decide shipping, a discount or whether the product is shown in the store.",
].join("\n");

/** The system turn: the Store manager, how it answers, and the brief. The same for every run of a workspace until its brief changes. */
export const draftSystemTurn = (brief: string): TextTurn => ({ role: "system", content: `${ROLES[DRAFT_ROLE].instructions}\n\n${SHAPE}\n\n${brief}` });

const inOne = (text: LocalText): string => text.en || text.ar;

/** What is asked: the person's own words, the store's facts, what the product says now, and for one group again, which part and why. */
export function draftRequest(input: {
  context: DraftContext;
  currency: string;
  /** What the product or the draft says now. */
  now: ProductProposal | null;
  /** The draft made again whole, asked for differently: what the person's words do not change is kept from it. */
  replaced?: ProductProposal | null;
  /** The product is in the store's catalog already. */
  exists?: boolean;
  group: DraftGroup | null;
  note: string | null;
  /** How many of the pictures are sent with the request. */
  picturesShown: number;
}): TextTurn {
  const { context } = input;
  // What the person says comes first: what they want changed now, then their words about the product.
  const parts: string[] = [];
  if (input.group) parts.push(`[Asked again]\nOnly this part is used from your answer: ${GROUP_KEYS[input.group]}.${input.note ? `\nWhat the person wants changed: ${input.note}` : ""}`);
  parts.push(`[What the person said about the product]\n${context.words || "Nothing more: work from what the product says now, the brief and the pictures."}`);
  const example = `{ ${context.languages.map((language) => `"${language}": "…"`).join(", ")} }`;
  parts.push(`[Languages]\nWrite every text in ${context.languages.map((language) => `${LANGUAGE_NAMES[language]} ("${language}")`).join(" and ")}. A text is an object with one entry per language: ${example}.`);
  parts.push(`[The store]\nCurrency: ${input.currency}.`);
  if (context.categories.length > 0) parts.push(`[Categories]\n${context.categories.map((category) => `"${category.id}": ${inOne(category.name)}`).join("\n")}`);
  if (context.specs.length > 0) {
    parts.push(`[Specs]\n${context.specs.map((spec) => `"${spec.id}": ${inOne(spec.name)} (${spec.type}${spec.type === "choice" ? `: ${spec.choices.map((choice) => `"${choice.id}" = ${inOne(choice.label)}`).join(", ")}` : ""})`).join("\n")}`);
  }
  parts.push(`[Pictures]\n${context.fileIds.length === 0 ? "None were given." : `${String(context.fileIds.length)} given, numbered from 1 in the order given${input.picturesShown < context.fileIds.length ? `; you see the first ${String(input.picturesShown)}` : ""}.`}`);
  if (context.hasOptions) parts.push("[Options]\nThe product has its options already: propose none.");
  if (input.now) parts.push(`[What it says now]\n${JSON.stringify({ title: input.now.title, description: input.now.description })}`);
  if (input.replaced) parts.push(`[The draft this takes the place of]\nKeep of it what the person's words do not change.\n${JSON.stringify({ title: input.replaced.title, description: input.replaced.description, options: input.replaced.options })}`);
  // A product in the store whose price is to change is not written anew for it: what is left out stays.
  if (input.exists && !input.group && context.words) parts.push("[A product the store already has]\nGive only the parts the person's words ask to change: a part you leave out stays as it is. Give every part only when they ask for the whole product to be prepared or improved.");
  return { role: "user", content: parts.join("\n\n") };
}

/**
 * The words of a draft asked for again without a word on the draft that waits: the new ones first,
 * then the earlier ones, so what only those said (a price, when the stock is what changes now) is
 * not lost. Null when the two do not fit together: nothing is cut without a word.
 */
export function wordsTogether(now: string, before: string): string | null {
  const words = before.trim() === "" || before.trim() === now.trim() ? now.trim() : `${now.trim()}\n\nSaid before that; where the two differ, what is above is right:\n${before.trim()}`;
  return words.length > DRAFT_WORDS_MAX ? null : words;
}

/** Where a draft nobody decided on yet stands, in words the Team chat can say. */
const STANDS = { making: "being prepared now", waiting: "waits for the person to approve it", failed: "could not be prepared" } as const;
/** The most of a draft's name the Team chat is told. */
const NAME_TOLD = 80;

/** What the Team chat is told of the drafts its chat asked for that nobody decided on yet: each by its id, so one of them can be asked for differently. "" for none. */
export function draftsNote(drafts: ReadonlyArray<{ id: string; name: string; productId: string | null; state: keyof typeof STANDS }>): string {
  if (drafts.length === 0) return "";
  return [
    "[Products the Store manager drafted for this chat, not approved yet]",
    ...drafts.map((draft) => `- draft ${draft.id}: "${draft.name.replace(/\s+/g, " ").slice(0, NAME_TOLD)}", ${draft.productId ? `for the product ${draft.productId}` : "a new product"}, ${STANDS[draft.state]}`),
    'When the person wants one of them different, propose it again (product_drafts, that product alone) with "changes": its id, and in "words" and "fileIds" everything known about it again, the change included. Once they confirm, it is made again in place of the draft there is, which can then no longer be approved.',
  ].join("\n");
}

const GROUP_KEYS: Record<DraftGroup, string> = { texts: `"title", "description" and "slug"`, details: `"category" and "specs"`, variants: `"options", "price" and "stock"`, pictures: `"pictures"` };
