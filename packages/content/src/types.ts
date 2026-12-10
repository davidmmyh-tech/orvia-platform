/**
 * Shape of everything the landing page shows. The CMS (built later inside the
 * super admin) will store content in this shape, so keep it stable.
 */

export type Locale = "en" | "ar";

export const locales: readonly Locale[] = ["en", "ar"] as const;

export const defaultLocale: Locale = "en";

/** Cookie that remembers the visitor's language choice. English is the default when it is absent. */
export const LOCALE_COOKIE = "orvia-locale";

export type LocalizedText = Record<Locale, string>;

export type Link = {
  label: LocalizedText;
  href: string;
};

/** Agent ids match `agents` in @orvia/brand, which supplies the color. */
export type AgentRef = "strategist" | "copywriter" | "designer" | "web-builder" | "social" | "analyst";

export type TaskTone = "done" | "working" | "queued";

export type RoomTask = {
  agent: AgentRef;
  task: LocalizedText;
  status: LocalizedText;
  tone: TaskTone;
};

export type TeamRoom = {
  title: LocalizedText;
  live: LocalizedText;
  tasks: RoomTask[];
  approval: {
    from: LocalizedText;
    draft: LocalizedText;
    approve: LocalizedText;
    requestChanges: LocalizedText;
  };
};

export type Hero = {
  eyebrow: LocalizedText;
  headline: LocalizedText;
  subheadline: LocalizedText;
  primaryCta: Link;
  secondaryCta: Link;
  room: TeamRoom;
};

export type Step = {
  title: LocalizedText;
  body: LocalizedText;
};

export type Agent = {
  id: AgentRef;
  name: LocalizedText;
  summary: LocalizedText;
};

export type LandingContent = {
  siteName: LocalizedText;
  nav: Link[];
  cta: LocalizedText;
  languageSwitch: LocalizedText;
  themeSwitch: { toDark: LocalizedText; toLight: LocalizedText };
  hero: Hero;
  how: { title: LocalizedText; steps: Step[] };
  team: { title: LocalizedText; subtitle: LocalizedText; agents: Agent[] };
  closing: { title: LocalizedText; subtitle: LocalizedText; cta: Link };
  footer: { copyright: LocalizedText; links: Link[] };
};

/** A legal page (privacy policy or terms). Drafts until reviewed by counsel. */
export type LegalSection = {
  heading: LocalizedText;
  paragraphs: LocalizedText[];
};

export type LegalDocument = {
  title: LocalizedText;
  updated: LocalizedText;
  intro: LocalizedText;
  sections: LegalSection[];
};

export type ContactChannel = {
  label: LocalizedText;
  value: LocalizedText;
};

export type ContactPage = {
  title: LocalizedText;
  subtitle: LocalizedText;
  channels: ContactChannel[];
  note: LocalizedText;
};

/**
 * URL for a page in a locale. English is at the root ("/", "/privacy");
 * Arabic is under "/ar" ("/ar", "/ar/privacy"). `slug` is "" for the home page.
 */
export function pathFor(locale: Locale, slug = ""): string {
  const base = locale === "en" ? "" : "/ar";
  const path = `${base}${slug ? `/${slug}` : ""}`;
  return path || "/";
}

/**
 * Resolve a content href for a locale. "#how" means that anchor on the home page;
 * "/privacy" means that page. Other values pass through unchanged.
 */
export function localizeHref(href: string, locale: Locale): string {
  if (href.startsWith("#")) return `${pathFor(locale)}${href}`;
  if (href.startsWith("/")) return pathFor(locale, href.slice(1));
  return href;
}

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}
