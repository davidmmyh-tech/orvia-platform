import type { AgentId } from "@orvistra/brand";

/**
 * The shape of the landing's own words, in one language. The landing's text is code, not CMS
 * content (decided 2026-12-20): a change is a deploy. Only pricing (Packages) and the contact
 * and legal pages are edited in the admin. Structure (order, icons, which role does what) lives
 * in the components; this holds only text, by key, so English and Arabic share one shape.
 */

/** A link: "#section" on the home page, or "/page". */
export type CopyLink = { label: string; href: string };

/** The roles the landing shows. The Analyst and the Copywriter are not roles of the team (team-roles.md). */
export type LandingRole = Exclude<AgentId, "analyst" | "copywriter">;

/** The roles the Team chat hands work to: every one but itself. */
export type PlayingRole = Exclude<LandingRole, "chat">;

/** The messages the hero's chat can be sent. */
export type StageScene = "launch" | "store" | "product" | "week";
export type FlowStep = "brief" | "ask" | "approve";
export type Principle = "approve" | "cost" | "languages" | "direct";
export type StorePoint = "brand" | "languages" | "domain" | "pictures" | "search" | "editor";
export type SellPoint = "cod" | "whatsapp" | "discounts" | "orders" | "sales" | "social";
/** What the dashboard marks "Soon". */
export type ComingItem = "messages" | "payment" | "couriers" | "marketplaces";
export type OrderState = "received" | "approved" | "shipped" | "delivered";

type Item = { title: string; body: string };

/** A wording per count: English has two, Arabic four. */
type Counted = Record<"one" | "two" | "few" | "other", string>;

export type LandingCopy = {
  siteName: string;
  /** Written under the name in the header and footer: Orvistra is for Egypt only. */
  country: string;
  /** The page's description for search engines and link previews. */
  description: string;
  nav: CopyLink[];
  cta: string;
  signIn: string;
  languageSwitch: string;
  themeSwitch: { toDark: string; toLight: string };

  roles: Record<LandingRole, { name: string; summary: string }>;

  hero: {
    headline: string;
    subheadline: string;
    primaryCta: CopyLink;
    free: string;
    /** One chat and the team playing from it. `parts`: what each role that works in a scene does; the others rest. */
    stage: {
      label: string;
      team: string;
      photos: string;
      confirm: string;
      confirmed: string;
      yours: string;
      pick: string;
      rests: string;
      scenes: Record<StageScene, { pick: string; message: string; reply: string; ready: string; parts: Partial<Record<PlayingRole, string>> }>;
    };
  };

  /** The same job two ways: chores to tick off, and one thing to approve. `count` has {done} and {total}. */
  easier: {
    title: string;
    subtitle: string;
    count: string;
    tools: { title: string; hint: string; finished: string; chores: string[] };
    ours: { title: string; message: string; hint: string; finished: string; approve: string; again: string; made: [string, string, string, string] };
  };
  how: { title: string; subtitle: string; steps: Record<FlowStep, Item & { example: string }> };

  team: {
    title: string;
    subtitle: string;
    /** The band's controls. `{role}` and `{number}` are for screen readers' labels. */
    band: { play: string; pause: string; another: string; hint: string; beats: string; beat: string };
    principles: Record<Principle, Item>;
  };

  store: {
    eyebrow: string;
    title: string;
    subtitle: string;
    points: Record<StorePoint, Item>;
    /** The templates, each shown by its own sample store: their names and summaries are the templates' own. */
    templates: {
      title: string;
      free: string;
      /** Above the kinds of products, each of which deals the template made for it. */
      ask: string;
      hint: string;
      previous: string;
      next: string;
      live: string;
      /** `{name}` is the template's, here and in `thumbnail`. */
      open: string;
      newTab: string;
      note: string;
      thumbnail: string;
      /** The dialog a sample store opens in. */
      screens: { label: string; computer: string; phone: string };
      loading: string;
      slow: string;
      retry: string;
      close: string;
    };
  };

  sell: {
    eyebrow: string;
    title: string;
    subtitle: string;
    points: Record<SellPoint, Item>;
    /** The decorative orders list in the section. */
    mock: { title: string; payment: string; states: Record<OrderState, string>; sales: string; period: string };
  };

  coming: { title: string; subtitle: string; soon: string; items: Record<ComingItem, Item> };

  /** The pricing section's own controls (the packages' words are the CMS's). */
  pricingView: {
    /** The filter shown when there are many packages of more than one kind. */
    kinds: { label: string; all: string; marketing: string; website: string; bundle: string };
    /** A card's longer list; `{count}` is how many lines it has. */
    more: string;
    less: string;
  };

  /**
   * The page after a package's card: what is added to the plan and what it comes to, before the
   * account (billing/customize-a-plan.md). Every number is the API's, in the `{…}` slots.
   */
  planPage: {
    title: string;
    intro: string;
    steps: { label: string; plan: string; account: string; pay: string; done: string };
    another: string;
    whatsIncluded: string;
    items: { workspaces: string; websites: string; credits: string };
    each: string;
    eachCredits: string;
    /** What the plan has of a thing before anything is added. */
    included: string;
    /** What was added, a wording per count (`countForm`). */
    added: { workspaces: Counted; websites: Counted; credits: string };
    /** The stepper's buttons, to a screen reader. */
    oneLess: string;
    oneMore: string;
    summary: string;
    firstPayment: string;
    /** The plan's own line in the payment. */
    planLine: string;
    toPay: string;
    payLater: string;
    noRenewal: string;
    signUp: string;
    signIn: string;
    failed: string;
    retry: string;
    /** The page opened with no plan in its address. */
    chooseFirst: string;
    /** The address asks for what is not on sale. */
    refused: string;
    seePlans: string;
    /** Another package that gives at least the same for less, when the API finds one. */
    deal: {
      title: string;
      price: string;
      gain: string;
      take: string;
      unlimited: string;
      features: Record<"websites" | "customDesigns" | "users" | "workspaces" | "aiCredits" | "rollover" | "storageMb", string>;
    };
  };

  /**
   * The free account's card, first in the pricing section (billing/free-account.md). Its numbers
   * come from the API (`packages_listPublic`'s `free`); `{count}`, `{size}`, `{users}` and
   * `{workspaces}` are replaced by them, never typed here.
   */
  freeCard: {
    name: string;
    description: string;
    /** After the price (0 EGP). */
    priceSuffix: string;
    features: {
      team: string;
      /** Left out when staff give no free credits. */
      credits: string;
      storage: string;
      /** The owner alone in one workspace (the free account's own limits). */
      solo: string;
      /** Any other numbers, should the limits change. */
      people: string;
      store: string;
    };
    /** What only a plan unlocks: going live. */
    goLive: string;
    cta: string;
  };

  /** The pricing section while a plan cannot be bought yet (`packages_listPublic`'s `subscriptionsOpen` is false). */
  plansClosed: {
    /** On each package's button, which is off. */
    cta: string;
    /** Under the cards. */
    note: string;
    /** The button to the contact page, beside the note. */
    demo: string;
    /** Before the phone number (lib/contact.ts). */
    call: string;
  };

  faq: { title: string; items: { question: string; answer: string }[] };

  /** `prompt` is the empty message box's own words. */
  closing: { title: string; prompt: string; subtitle: string; cta: CopyLink };

  /** `email` and `phone` name the footer's contact links for screen readers; the details are in lib/contact.ts. */
  footer: {
    copyright: string;
    links: CopyLink[];
    email: string;
    phone: string;
    address: string;
    /** Above each column: the page's sections (`nav`), `links`, and how to reach us. */
    headings: { product: string; company: string; contact: string };
  };
  /** The header's menu button on a narrow screen, for screen readers. */
  menu: { open: string; close: string };
};
