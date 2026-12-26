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

export type HeroRow = "plan" | "posts" | "site" | "products";
export type FlowStep = "brief" | "make" | "post" | "store" | "sell";
export type Principle = "approve" | "cost" | "languages" | "ask";
export type SetupAction = "brief" | "campaign" | "site" | "products" | "shots" | "publish";
export type StorePoint = "brand" | "languages" | "readable" | "pictures" | "search" | "editor";
export type SellPoint = "cod" | "whatsapp" | "discounts" | "orders" | "sales" | "social";
export type OrderState = "received" | "approved" | "shipped" | "delivered";

type Item = { title: string; body: string };

/** A wording per count: English has two, Arabic four. */
type Counted = Record<"one" | "two" | "few" | "other", string>;

export type LandingCopy = {
  siteName: string;
  /** The page's description for search engines and link previews. */
  description: string;
  nav: CopyLink[];
  cta: string;
  signIn: string;
  languageSwitch: string;
  themeSwitch: { toDark: string; toLight: string };

  roles: Record<LandingRole, { name: string; summary: string }>;

  hero: {
    eyebrow: string;
    headline: string;
    subheadline: string;
    primaryCta: CopyLink;
    secondaryCta: CopyLink;
    points: string[];
    panel: {
      title: string;
      live: string;
      rows: Record<HeroRow, { task: string; status: string }>;
      approval: { from: string; draft: string; approve: string; requestChanges: string };
      order: { label: string; detail: string };
    };
  };

  how: { eyebrow: string; title: string; subtitle: string; stages: { marketing: string; store: string; sales: string }; steps: Record<FlowStep, Item> };

  team: {
    eyebrow: string;
    title: string;
    subtitle: string;
    groups: { marketing: string; store: string };
    principlesTitle: string;
    principles: Record<Principle, Item>;
  };

  setup: { eyebrow: string; title: string; subtitle: string; actions: Record<SetupAction, { action: string; body: string }> };

  store: {
    eyebrow: string;
    title: string;
    subtitle: string;
    points: Record<StorePoint, Item>;
    /** The templates, each shown by its own sample store: their names and summaries are the templates' own. */
    templates: { title: string; free: string; bestFor: string; live: string; newTab: string; note: string; thumbnail: string };
  };

  sell: {
    eyebrow: string;
    title: string;
    subtitle: string;
    points: Record<SellPoint, Item>;
    next: { label: string; items: string[] };
    /** The decorative orders list in the section. */
    mock: { title: string; payment: string; states: Record<OrderState, string>; sales: string; period: string };
  };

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

  closing: { title: string; subtitle: string; cta: CopyLink };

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
