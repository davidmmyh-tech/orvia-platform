/**
 * What a page of the store is for, and how it is built (docs/features/sites/custom-pages.md, The
 * kinds of page). A page is one kind; the kind gives its sections in order and the facts each one
 * needs, so a page is an argument that leads somewhere and not a stack of blocks. The Team chat or
 * the person chooses; what they decided for the page stands over it. Pure.
 */

export interface PageSection {
  /** What the section says or shows. */
  says: string;
  /** The fact it is made of: with none given, the section is left out. Absent: always there. */
  needs?: string;
}
export interface PageKindWords {
  /** What it is good for: told to whoever chooses. */
  fits: string;
  /** The one thing the visitor should do, and where the page asks for it. */
  leads: string;
  sections: readonly PageSection[];
}

export const PAGE_KINDS = {
  offer: {
    fits: "a real offer with its terms: a discount, a bundle, free delivery",
    leads: "Leads to buying what is on offer. The products are reached without reading the page to its end.",
    sections: [
      { says: "The offer whole, in one heading: what, how much and on what; under it, until when and any condition." },
      { says: "The discount's live block.", needs: "a discount in the list that is this offer" },
      { says: "The products it is on, as live blocks." },
      { says: "How to get it, in three short steps at most.", needs: "a code, a condition or a step the visitor must know" },
      { says: "One or two answers to what stops people from buying (delivery, sending it back, how to pay).", needs: "that fact in the brief, or the store's policies to link to" },
      { says: "The offer again in a line, with its end, and the way to the products." },
    ],
  },
  launch: {
    fits: "something new: one product, a service, a branch",
    leads: "Leads to buying the new thing, or to seeing it whole.",
    sections: [
      { says: "What is new, by its name, and the one reason to care about it." },
      { says: "The product's live block with its buy button.", needs: "the product in the list" },
      { says: "Two to four details that matter in use, each a short heading and a line: what it is made of, how it is used, what is in it.", needs: "those details" },
      { says: "One real moment of using it." },
      { says: "Who it is for, and who would be better with something else.", needs: "a fact that says so" },
      { says: "The way to get it, with the buy button again." },
    ],
  },
  collection: {
    fits: "several products seen together: a collection, a category, a set, a marketplace's picks",
    leads: "Leads to choosing one. The visitor compares more than they read.",
    sections: [
      { says: "What brings these products together, in a heading and a line." },
      { says: "The products, as live blocks. When they fall into groups people really choose by (a use, a budget, a person), a group each with a heading and a line; at most four." },
      { says: "How to choose between them: which one for whom, a line each.", needs: "a difference between them that is a fact" },
      { says: "What is the same for all of them: how they are made, checked or delivered.", needs: "that fact" },
      { says: "The way to everything else in the store." },
    ],
  },
  occasion: {
    fits: "a date people buy for: Ramadan, Eid, Mother's Day, back to school, winter",
    leads: "Leads to choosing something in time for the day.",
    sections: [
      { says: "The occasion through one moment the reader knows, not a greeting." },
      { says: "Ideas by who they are for or what they are for, two to four groups, each with its products as live blocks." },
      { says: "The occasion's offer, with its discount's live block.", needs: "an offer that exists" },
      { says: "The last day to order to have it in time.", needs: "that day, given" },
      { says: "The way to the products, in one line." },
    ],
  },
  story: {
    fits: "who the business is and why to trust it: its beginning, how it works, the people in it",
    leads: "Leads to the products only at its end. It sells nothing before that.",
    sections: [
      { says: "What the business believes or does its own way, in one plain sentence." },
      { says: "How it began: one short true scene.", needs: "how it began" },
      { says: "How the work is done, step by step or through one detail.", needs: "how it is made or chosen" },
      { says: "What the customer can count on, as facts.", needs: "those facts" },
      { says: "A few products to begin with, as a live block, and the way to write to the business." },
    ],
  },
  questions: {
    fits: "what people ask before they buy: delivery, sizes, sending back, how to pay, how to use it",
    leads: "Leads to an answer fast, then to asking the business what is still not clear.",
    sections: [
      { says: "What is answered here, in a heading and a line." },
      { says: "The questions, each a heading in the customer's own words with an answer that begins with the answer; the most asked first, in groups when there are more than six." },
      { says: "The policies that say it whole, as links." },
      { says: "The way to ask something else: the WhatsApp button when the store has one, else the contact page." },
    ],
  },
} as const satisfies Record<string, PageKindWords>;
export type PageKind = keyof typeof PAGE_KINDS;
export const PAGE_KIND_IDS = Object.keys(PAGE_KINDS) as PageKind[];

/** The kind written or stored, or null when it is none of ours. */
export const pageKindOf = (written: unknown): PageKind | null => {
  const id = typeof written === "string" ? written.trim().toLowerCase() : "";
  return Object.hasOwn(PAGE_KINDS, id) ? (id as PageKind) : null;
};

const kindsList = PAGE_KIND_IDS.map((id) => `"${id}" (${PAGE_KINDS[id].fits})`).join(", ");

/** Said to the Team chat wherever it asks for a page: the kinds, to choose one of. */
export const PAGE_KIND_SHAPE = `one of ${kindsList}. Always given for a new page. The page's sections and their order follow from it; choose "offer" only for an offer that exists. Before proposing, ask for the one fact the page cannot do without when it is missing (an offer's terms, the last day to order, how the business began). Say the kind in plain words, never by its id.`;

const RULES = 'A section whose fact ("only with") you were not given is left out whole: never made up, never left as a gap. What the person or the campaign asked for stands over this list: a section they ask for is added where it belongs, and one they do not want goes.';

/** Said to the Web designer of a page whose kind was chosen. `again`: the page is there, and is brought to this kind. */
export function pageKindNote(kind: PageKind, again = false): string {
  const { fits, leads, sections }: PageKindWords = PAGE_KINDS[kind];
  return [
    "[What kind of page it is]",
    `It is for ${fits}. ${leads}`,
    `${again ? "Bring the page as it is to these sections, in this order, keeping what it says that is still true:" : "Its sections, in this order:"}`,
    ...sections.map(({ says, needs }, index) => `${String(index + 1)}. ${says}${needs ? ` (only with: ${needs})` : ""}`),
    RULES,
  ].join("\n");
}

/** Said to the Web designer of a new page when nobody chose: it settles on one kind before writing. */
export const PAGE_KINDS_NOTE = [
  "[What kind of page it is]",
  "Nobody chose. Settle on the one kind that suits what is asked, and build the page as it is built:",
  ...PAGE_KIND_IDS.map((id) => {
    const { fits, leads, sections }: PageKindWords = PAGE_KINDS[id];
    return `- For ${fits}. ${leads} Sections: ${sections.map(({ says, needs }, index) => `${String(index + 1)}) ${says}${needs ? ` (only with: ${needs})` : ""}`).join(" ")}`;
  }),
  RULES,
].join("\n");

/** How every page is written, whatever its kind: said to the Web designer with the shape of its answer. The brief's voice stands over it. */
export const PAGE_CRAFT = [
  "How to write a page. The brief's voice stands over everything here.",
  "A page has one job. The first screen says what this is, who it is for and what to do, on a phone, before any scrolling: one h1 of at most ten words, a line or two under it, one button.",
  "Each section makes one point, and its heading says that point: read alone, the headings tell the whole page. Two to four short lines under a heading are enough; a visitor scans.",
  "One action, in the same words each time it is asked for. Say what happens when it is pressed (See the gift sets), never Learn more or Click here.",
  "Prefer a fact to praise: what it is made of, how long it takes, what is in the box. Leave out any sentence that would be as true of any other shop, and any claim with nothing behind it (the best, unique, high quality).",
  "Never repeat in words what a live block already shows. Vary how sections are laid out, so no two in a row look the same, and leave room between them.",
  "Stop when it is said: a short page that is all true beats a long one that is filled in.",
].join("\n");
