/**
 * The rules of the Web designer's pages (docs/features/sites/custom-pages.md): what is asked, and
 * how an answer is read. Pure: no database, no clock. The template's own instructions are always
 * part of the asking, so a page keeps the store's identity; what a page may hold is the cleaner's.
 */
import type { Language } from "@orvistra/templates";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { type RoleId, ROLES } from "@/modules/core/team/team.module";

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
const STYLE_MARK = "===STYLE===";
const END_MARK = "===END===";

/** How a page is answered and what it may hold: said after who the Web designer is, before the template's own instructions and the brief. */
const PAGE_SHAPE = [
  "You are asked for one page of the business's online store. Answer in this shape and nothing else, with no Markdown and no explanation:",
  `${pageMark("en")}\n(the page's HTML; one such part for each language you are asked for)\n${STYLE_MARK}\n(the CSS the page needs beyond the classes below, once for every language; usually empty)\n${END_MARK}`,
  "The HTML is the inside of the page only: the store draws its own header and footer around it. No html, head or body, no script, no style attribute, no form, no iframe, no img: the person adds pictures after you.",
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
export const pageSystemTurn = (instructions: string, brief: string): TextTurn => ({ role: "system", content: `${ROLES[PAGE_WRITER].instructions}\n\n${PAGE_SHAPE}\n\n[The store's design]\n${instructions}\n\n${brief}` });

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
  languages: readonly Language[];
  /** The campaign a landing page belongs to. */
  campaign: { goal: string; summary: string } | null;
  choices: PageChoices;
  /** The page as it is, when it is asked for again. */
  now: { html: string; css: string } | null;
}

/** What is asked: the person's own words first, then what the page is, the languages, what it may place, and the page as it is. */
export function pageRequest({ title, note, languages, campaign, choices, now }: PageAsk): TextTurn {
  const parts: string[] = [];
  if (note) parts.push(`[What the person asked for]\n${note}`);
  parts.push(`[The page]\n${campaign ? "The landing page of a campaign: the people its posts and ads bring arrive here, and it should lead them to one thing to do." : "A page of the store."} Its title: ${title}`);
  if (campaign) parts.push(`[Campaign goal]\n${campaign.goal}${campaign.summary ? `\n\n[What was agreed in the campaign]\n${campaign.summary}` : ""}`);
  parts.push(`[Languages]\n${languages.map((language) => `${LANGUAGE_NAMES[language]}: ${pageMark(language)}`).join("\n")}`);
  const list = (label: string, letter: string, items: ReadonlyArray<{ name: string }>) => {
    if (items.length > 0) parts.push(`[${label}]\n${items.map((item, index) => `${letter}${String(index + 1)}: ${item.name}`).join("\n")}`);
  };
  list("Products", "p", choices.products);
  list("Categories", "c", choices.categories);
  list("Discounts", "d", choices.discounts);
  if (choices.chat) parts.push("[WhatsApp]\nThe store has a WhatsApp button.");
  if (now) parts.push(`[The page as it is now: keep what the person did not ask to change]\n${now.html}${now.css ? `\n\n[Its style]\n${now.css}` : ""}`);
  return { role: "user", content: parts.join("\n\n") };
}

const MARK = /===\s*(?:PAGE\s+(en|ar)|(STYLE)|(END))\s*===/gi;
/** A model that wraps a part in a code fence means the part. */
const unfenced = (text: string): string => text.trim().replace(/^```[a-z]*\s*\n?/i, "").replace(/\n?```$/, "").trim();

/**
 * The pages in a model's answer, per language asked for, with the short names turned into the
 * store's own ids. A name that was not given names nothing, so its block is left out by the
 * cleaner. Null when the answer holds no page.
 */
export function readPages(answer: string, languages: readonly Language[], choices: PageChoices): Partial<Record<Language, { html: string; css: string }>> | null {
  const marks = [...answer.matchAll(MARK)];
  const html: Partial<Record<Language, string>> = {};
  let css: string | null = null;
  for (const [index, mark] of marks.entries()) {
    if (mark[3]) break;
    const part = unfenced(answer.slice(mark.index + mark[0].length, marks[index + 1]?.index ?? answer.length));
    const language = mark[1]?.toLowerCase() as Language | undefined;
    if (language) html[language] ??= part;
    else css ??= part;
  }
  const ids: Record<string, ReadonlyArray<{ id: string }>> = { p: choices.products, c: choices.categories, d: choices.discounts };
  const named = (text: string) => text.replace(/(data-(?:product|category|discount)\s*=\s*)(["'])\s*([pcd])(\d{1,3})\s*\2/gi, (_, name: string, quote: string, letter: string, at: string) => `${name}${quote}${ids[letter.toLowerCase()]?.[Number(at) - 1]?.id ?? ""}${quote}`);
  const pages = Object.fromEntries(languages.flatMap((language) => (html[language] ? [[language, { html: named(html[language]), css: css ?? "" }]] : [])));
  return Object.keys(pages).length > 0 ? pages : null;
}
