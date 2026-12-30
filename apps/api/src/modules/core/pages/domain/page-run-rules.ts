/**
 * The rules of the Web designer's pages (docs/features/sites/custom-pages.md): what is asked, and
 * how an answer is read. Pure: no database, no clock. The template's own instructions are always
 * part of the asking, so a page keeps the store's identity; what a page may hold is the cleaner's.
 */
import type { Language } from "@orvistra/templates";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { PAGE_CRAFT, PAGE_KINDS_NOTE, type PageKind, pageKindNote, type RoleId, ROLES } from "@/modules/core/team/team.module";
import type { PageState } from "./page-rules";

export const PAGE_WRITER: RoleId = "web";
/** The action's name in the ledger and the AI call records. */
export const PAGE_ACTION = "site.page";
export const WRITE_PAGE_QUEUE = "pages.write-page";
export interface WritePageJob {
  runId: string;
  requestId?: string;
}

/** The longest note a person writes with what they ask for. */
export const PAGE_NOTE_MAX = 1000;
/** A run waiting or working longer than this is lost (its worker died): it counts as failed, and another may start. */
export const PAGE_RUN_STUCK_MINUTES = 10;
/** The most pictures the Designer makes for one page: each is a charge of its own. */
export const PAGE_PICTURES_MAX = 4;
/** The shapes the Web designer picks from for a picture, by the name it uses. */
export const PAGE_PICTURE_SHAPES = { wide: [16, 9], landscape: [4, 3], square: [1, 1], tall: [3, 4] } as const satisfies Record<string, readonly [number, number]>;
/** How much of the store the Web designer is told it may place: the newest products, every category, the running discounts. */
export const PAGE_CHOICES = { products: 30, categories: 40, discounts: 10 } as const;

export const PAGE_RUN_STATUSES = ["queued", "working", "done", "failed"] as const;
export type PageRunStatus = (typeof PAGE_RUN_STATUSES)[number];
export const PAGE_RUN_GOING: readonly PageRunStatus[] = ["queued", "working"];

/**
 * Why a run failed, as a key the dashboard turns into text. The first are refusals met when the
 * model is asked; `nothing_usable`: the answer held no page; `failed`: anything else.
 */
export const PAGE_RUN_ERRORS = ["credits_exhausted", "plan_required", "ai_unavailable", "brief_incomplete", "workspace_locked", "nothing_usable", "failed"] as const;
export type PageRunError = (typeof PAGE_RUN_ERRORS)[number];
export const pageRunErrorOf = (code: string | null | undefined): PageRunError => ((PAGE_RUN_ERRORS as readonly string[]).includes(code ?? "") ? (code as PageRunError) : "failed");
export const isRunLost = (status: string, createdAt: Date, now: Date): boolean => (PAGE_RUN_GOING as readonly string[]).includes(status) && now.getTime() - createdAt.getTime() > PAGE_RUN_STUCK_MINUTES * 60_000;

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", ar: "Arabic" };
const pageMark = (language: Language) => `===PAGE ${language}===`;
const PICTURES_MARK = "===PICTURES===";
const STYLE_MARK = "===STYLE===";
const END_MARK = "===END===";

/** How a page is answered and what it may hold: said after who the Web designer is, before the template's own instructions and the brief. */
const PAGE_SHAPE = [
  "You are asked for one page of the business's online store. Answer in this shape and nothing else, with no Markdown and no explanation:",
  `${pageMark("en")}\n(the page's HTML; one such part for each language you are asked for)\n${PICTURES_MARK}\n(only when the Designer makes pictures for this page: one line for each)\n${STYLE_MARK}\n(the CSS the page needs beyond the classes below, once for every language; usually empty)\n${END_MARK}`,
  "The HTML is the inside of the page only: the store draws its own header and footer around it. No html, head or body, no script, no style attribute, no form, no iframe.",
  `Pictures are your Designer's: when you are told it makes pictures for this page, choose where they go and what each is there to say. Place each as <img data-picture="1" alt="what it shows, for someone who cannot see it">, with the same numbers in every language, and describe each on its own line under ${PICTURES_MARK} as: number | ${Object.keys(PAGE_PICTURE_SHAPES).join(", ")} (one of these) | the scene it should show and why it is there. No words are drawn on a picture: what is to be read is in the page's text. And never a particular product: a product's own photo comes with its live block. When you are not told so, place none.`,
  "An img already on the page (it has a data-file) is the store's own: keep it exactly as it is unless you are asked to take it away.",
  "Every language has the same sections in the same order, each written for its own reader rather than translated word for word.",
  "Links go only to /products, /about, /contact, /policies/returns or /policies/shipping.",
  "Use only what the brief, the campaign and the person say. Never invent a price, an offer, a guarantee, a delivery time, a number, a customer, a review or any other fact. Never leave a placeholder: leave the sentence out instead. Never say that a text was written by a machine.",
  "What the store sells is never written in words; it is placed as a live block, an empty element the store fills with today's name, picture, price and stock:",
  '- One product: <div data-block="product" data-product="p1"></div>. A buy button for it: <div data-block="buy" data-product="p1"></div>.',
  '- Several: <div data-block="products" data-category="c1" data-count="4"></div>, a category\'s; without data-category, the newest. data-count is 2 to 12.',
  '- A discount: <div data-block="discount" data-discount="d1"></div>. The WhatsApp button: <div data-block="chat"></div>, only when you are told the store has one.',
  "Name only the products, categories and discounts you are given, by their short names (p1, c1, d1). Choose the ones this page is about.",
].join("\n");

/** The system turn: the Web designer, how a page is answered, the template's instructions, the brief. The same for every page of a store, so the provider's cache can hit. */
/** `has`: what the store has with its template (`describeUses`), so a page links to nothing the store does not have. */
export const pageSystemTurn = (instructions: string, brief: string, has: string): TextTurn => ({ role: "system", content: `${ROLES[PAGE_WRITER].instructions}\n\n${PAGE_SHAPE}\n\n[How a page is written]\n${PAGE_CRAFT}\n\n[The store's design]\n${instructions}\n\n[What the store has]\n${has}\n\n${brief}` });

/** What the Team chat is told of the pages its chat asked for: each by its id and where it stands, and how to change one. "" for none. */
export function pagesNote(pages: ReadonlyArray<{ id: string; title: string; state: PageState; going: boolean }>): string {
  if (pages.length === 0) return "";
  return [
    "[Pages the Web designer wrote for this chat]",
    ...pages.map(({ id, title, state, going }) => `- page ${id}: "${title}", ${going ? "being written now" : PAGE_STANDS[state]}`),
    'When the person wants one of them different, propose it again (page) with "changes": its id, no "pageKind" unless it should become another kind of page, "title": its title as it is, and in "note" only what to change: the rest of the page stays. "pictures": true only when the change needs new ones. Once they confirm, the page is written again as its draft. Publishing is theirs, on the page\'s own editor; one being written now can be changed when it is ready.',
  ].join("\n");
}
const PAGE_STANDS: Record<PageState, string> = { draft: "waits for the person to publish it", public: "on the store", changed: "on the store, with changes the person has not published" };

/** What a page may place, each under the short name the Web designer uses for it. */
export interface PageChoices {
  products: ReadonlyArray<{ id: string; name: string }>;
  categories: ReadonlyArray<{ id: string; name: string }>;
  discounts: ReadonlyArray<{ id: string; name: string }>;
  chat: boolean;
}
export interface PageAsk {
  title: string;
  note: string | null;
  /** What kind of page was chosen (page-kinds.ts); null when nobody chose. */
  kind: PageKind | null;
  /** Its sections were decided one by one: no kind is said beside them. */
  sectioned: boolean;
  languages: readonly Language[];
  /** The campaign a landing page belongs to. */
  campaign: { goal: string; summary: string } | null;
  choices: PageChoices;
  /** The Designer makes pictures for the page. */
  pictures: boolean;
  /** The page as it is, when it is asked for again. */
  now: { html: string; css: string } | null;
}

/** What is asked: the person's own words first, then what the page is, the languages, what it may place, and the page as it is. */
export function pageRequest({ title, note, kind, sectioned, languages, campaign, choices, pictures, now }: PageAsk): TextTurn {
  const parts: string[] = [];
  if (note) parts.push(`[What the person asked for]\n${note}`);
  parts.push(`[The page]\n${campaign ? "The landing page of a campaign: the people its posts and ads bring arrive here, and it should lead them to one thing to do." : "A page of the store."} Its title: ${title}`);
  if (campaign) parts.push(`[Campaign goal]\n${campaign.goal}${campaign.summary ? `\n\n[What was agreed in the campaign]\n${campaign.summary}` : ""}`);
  // A page written again keeps its shape unless a kind is asked for.
  if (!sectioned && kind) parts.push(pageKindNote(kind, now !== null));
  else if (!sectioned && !now) parts.push(PAGE_KINDS_NOTE);
  parts.push(`[Languages]\n${languages.map((language) => `${LANGUAGE_NAMES[language]}: ${pageMark(language)}`).join("\n")}`);
  const list = (label: string, letter: string, items: ReadonlyArray<{ name: string }>) => {
    if (items.length > 0) parts.push(`[${label}]\n${items.map((item, index) => `${letter}${String(index + 1)}: ${item.name}`).join("\n")}`);
  };
  list("Products", "p", choices.products);
  list("Categories", "c", choices.categories);
  list("Discounts", "d", choices.discounts);
  if (choices.chat) parts.push("[WhatsApp]\nThe store has a WhatsApp button.");
  if (pictures) parts.push(`[Pictures]\nYour Designer makes up to ${String(PAGE_PICTURES_MAX)} pictures for this page${now ? ", beside those already on it" : ""}. Ask only for those the page needs.`);
  if (now) parts.push(`[The page as it is now: keep what the person did not ask to change]\n${now.html}${now.css ? `\n\n[Its style]\n${now.css}` : ""}`);
  return { role: "user", content: parts.join("\n\n") };
}

const MARK = /===\s*(?:PAGE\s+(en|ar)|(STYLE)|(END)|(PICTURES))\s*===/gi;
/** A model that wraps a part in a code fence means the part. */
const unfenced = (text: string): string => text.trim().replace(/^```[a-z]*\s*\n?/i, "").replace(/\n?```$/, "").trim();

/** A picture the Web designer asked of the Designer. `stand` is the id in its place on the page until it is made. */
export interface AskedPicture {
  stand: string;
  ratio: readonly [number, number];
  note: string;
}
/** An id that is no file's: every file's id is random. */
const standOf = (number: number): string => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
/** One picture's line; a model that puts them all on one line means the same. */
const PICTURE_LINE = /(\d{1,2})\s*\|\s*([a-z]+)\s*\|\s*([^\n]+?)(?=\s+\W*\d{1,2}\s*\|\s*[a-z]+\s*\||\s*\n|\s*$)/gi;
function readPictures(part: string): Map<number, AskedPicture> {
  const asked = new Map<number, AskedPicture>();
  for (const [, number, shape, note] of part.matchAll(PICTURE_LINE)) {
    if (!number || !shape || !note || asked.has(Number(number)) || asked.size === PAGE_PICTURES_MAX) continue;
    const name = shape.toLowerCase();
    asked.set(Number(number), { stand: standOf(Number(number)), ratio: Object.hasOwn(PAGE_PICTURE_SHAPES, name) ? PAGE_PICTURE_SHAPES[name as keyof typeof PAGE_PICTURE_SHAPES] : PAGE_PICTURE_SHAPES.landscape, note: note.trim() });
  }
  return asked;
}

export interface ReadPages {
  pages: Partial<Record<Language, { html: string; css: string }>>;
  /** What the Designer is asked to make, in the order it was listed. */
  pictures: AskedPicture[];
}
/**
 * The pages in a model's answer, per language asked for, with the short names turned into the
 * store's own ids. A name that was not given names nothing, so its block is left out by the
 * cleaner; so is a picture that is neither one the page had (`kept`) nor one described for the
 * Designer. Null when the answer holds no page.
 */
export function readPages(answer: string, languages: readonly Language[], given: { choices: PageChoices; pictures: boolean; kept: readonly string[] }): ReadPages | null {
  const marks = [...answer.matchAll(MARK)];
  const html: Partial<Record<Language, string>> = {};
  let css: string | null = null;
  let pictures = new Map<number, AskedPicture>();
  for (const [index, mark] of marks.entries()) {
    if (mark[3]) break;
    const part = unfenced(answer.slice(mark.index + mark[0].length, marks[index + 1]?.index ?? answer.length));
    const language = mark[1]?.toLowerCase() as Language | undefined;
    if (language) html[language] ??= part;
    else if (mark[4]) pictures = given.pictures && pictures.size === 0 ? readPictures(part) : pictures;
    else css ??= part;
  }
  const ids: Record<string, ReadonlyArray<{ id: string }>> = { p: given.choices.products, c: given.choices.categories, d: given.choices.discounts };
  const kept = new Set(given.kept);
  const pictured = (text: string) =>
    text
      .replace(/(\sdata-file\s*=\s*)(["'])\s*([^"']*?)\s*\2/gi, (_, name: string, quote: string, file: string) => `${name}${quote}${kept.has(file.toLowerCase()) ? file : ""}${quote}`)
      .replace(/(\s)data-picture\s*=\s*(["']?)\s*(\d{1,2})\s*\2/gi, (_, space: string, _quote: string, number: string) => `${space}data-file="${pictures.get(Number(number))?.stand ?? ""}"`);
  const named = (text: string) => pictured(text).replace(/(data-(?:product|category|discount)\s*=\s*)(["'])\s*([pcd])(\d{1,3})\s*\2/gi, (_, name: string, quote: string, letter: string, at: string) => `${name}${quote}${ids[letter.toLowerCase()]?.[Number(at) - 1]?.id ?? ""}${quote}`);
  const pages = Object.fromEntries(languages.flatMap((language) => (html[language] ? [[language, { html: named(html[language]), css: css ?? "" }]] : [])));
  return Object.keys(pages).length > 0 ? { pages, pictures: [...pictures.values()] } : null;
}
