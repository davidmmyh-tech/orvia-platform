/**
 * The workspace's pages, in the side menu's order, and who sees each (decided 2026-12-21): the one
 * list the side menu and the command search read, so a page is never offered where its link is
 * not. A page's `sections` are the places inside it the search can open directly (a tab, a group).
 * The side menu shows the pages in a few groups under a heading (decided 2026-12-22), the Team chat's
 * chat (the workspace's home, decided 2026-12-23) and the Dashboard above them, so it reads as short sets instead of one long column; the list keeps the groups' order.
 * The API refuses on its own; this only keeps what a person cannot use out of sight. Pure.
 */
import type { LucideIcon } from "lucide-react";
import { BarChart3, CalendarDays, Coins, Contact, CreditCard, Files, Globe, Inbox, LayoutDashboard, ListChecks, Megaphone, MessageCircle, MessagesSquare, Package, Palette, Percent, Receipt, Share2, ShoppingBag, Store, TrendingUp, Truck, Users } from "lucide-react";
import type { MessageKey } from "../i18n";

/** What decides what a person sees in a workspace: the flags staff set, and their role in its account. */
export interface NavContext {
  role: "owner" | "admin" | "member" | undefined;
  flags: { team: boolean; publishing: boolean; brief: boolean; brand: boolean; sites: boolean; messages: boolean; storePayments: boolean };
}

/** The side menu's groups, in order: what the team works from first, then the work with the team, social, the store and its sales, and last what is not built yet. */
export const NAV_GROUPS = ["setup", "work", "social", "store", "selling", "soon"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export interface PageSection {
  id: string;
  label: MessageKey;
  search: Record<string, string>;
}

export interface WorkspacePage {
  id: string;
  /** The side menu's group it sits in; none for the chat and the Dashboard, which stand above them. */
  group?: NavGroup;
  to: string;
  label: MessageKey;
  icon: LucideIcon;
  /** Not built yet: in the "Coming soon" group, marked "Soon", its page only says what is coming. `about` says it in one line on the Dashboard. */
  soon?: { about: MessageKey };
  /** Current only on the page itself, not on the pages under it (the chat: every page's path starts with it). */
  exact?: boolean;
  /** What the link always carries (a page whose search has defaults). */
  search?: Record<string, string>;
  /** Other words that find it, in the search. */
  keywords?: readonly MessageKey[];
  /** Pages under it the search also offers; the side menu does not list them. */
  children?: ReadonlyArray<Omit<WorkspacePage, "icon" | "children" | "show" | "group"> & { show?: (ctx: NavContext) => boolean }>;
  sections?: readonly PageSection[];
  show: (ctx: NavContext) => boolean;
}

const managers = (ctx: NavContext) => ctx.role === "owner" || ctx.role === "admin";
const always = () => true;

export const WORKSPACE_PAGES: readonly WorkspacePage[] = [
  // The workspace opens on the Team chat (onboarding.md); its summary is the Dashboard.
  { id: "chat", to: "/w/$workspaceId", label: "nav.chat", icon: MessagesSquare, exact: true, show: always },
  { id: "dashboard", to: "/w/$workspaceId/dashboard", label: "nav.dashboard", icon: LayoutDashboard, show: always },

  // Setup: what the team works from.
  { id: "brief", group: "setup", to: "/w/$workspaceId/brief", label: "nav.brief", icon: Store, show: (ctx) => ctx.flags.brief },
  { id: "brand", group: "setup", to: "/w/$workspaceId/brand", label: "nav.brand", icon: Palette, show: (ctx) => ctx.flags.brand },
  { id: "files", group: "setup", to: "/w/$workspaceId/files", label: "nav.files", icon: Files, show: (ctx) => ctx.flags.brand },

  // Work: the team and what it is doing.
  {
    id: "team",
    group: "work",
    to: "/w/$workspaceId/team",
    label: "nav.team",
    icon: Users,
    show: (ctx) => ctx.flags.team,
    // The workspace's own skills (skills.md): opened from the chat, found by the search.
    children: [{ id: "team.skills", to: "/w/$workspaceId/team/skills", label: "nav.search.teamSkills" }],
  },
  {
    id: "tasks",
    group: "work",
    to: "/w/$workspaceId/team/tasks",
    label: "nav.tasks",
    icon: ListChecks,
    show: (ctx) => ctx.flags.team,
    sections: [
      { id: "needs_you", label: "team.tasks.group.needs_you", search: { group: "needs_you" } },
      { id: "working", label: "team.tasks.group.working", search: { group: "working" } },
      { id: "done", label: "team.tasks.group.done", search: { group: "done" } },
    ],
  },
  { id: "campaigns", group: "work", to: "/w/$workspaceId/campaigns", label: "nav.campaigns", icon: Megaphone, show: always },
  { id: "calendar", group: "work", to: "/w/$workspaceId/calendar", label: "nav.calendar", icon: CalendarDays, show: (ctx) => ctx.flags.team },

  // Social: the accounts posts go out on, and how they did.
  { id: "channels", group: "social", to: "/w/$workspaceId/channels", label: "nav.channels", icon: Share2, show: (ctx) => ctx.flags.team && ctx.flags.publishing },
  {
    id: "analytics",
    group: "social",
    to: "/w/$workspaceId/analytics",
    label: "nav.analytics",
    icon: BarChart3,
    search: {},
    show: (ctx) => ctx.flags.team && ctx.flags.publishing,
    sections: [
      { id: "overview", label: "analytics.tab.overview", search: { tab: "overview" } },
      { id: "posts", label: "analytics.tab.posts", search: { tab: "posts" } },
      { id: "audience", label: "analytics.tab.audience", search: { tab: "audience" } },
      { id: "campaigns", label: "analytics.tab.campaigns", search: { tab: "campaigns" } },
    ],
  },

  // Store: what the store is and offers.
  {
    id: "website",
    group: "store",
    to: "/w/$workspaceId/website",
    label: "nav.website",
    icon: Globe,
    show: (ctx) => ctx.flags.sites,
    children: [
      { id: "website.editor", to: "/w/$workspaceId/website/editor", label: "nav.search.websiteEditor" },
      { id: "website.pages", to: "/w/$workspaceId/website/pages", label: "nav.search.websitePages" },
      { id: "website.templates", to: "/w/$workspaceId/website/templates", label: "nav.search.websiteTemplates" },
      { id: "website.design", to: "/w/$workspaceId/website/design", label: "nav.search.websiteDesign", show: managers },
    ],
  },
  {
    id: "products",
    group: "store",
    to: "/w/$workspaceId/products",
    label: "nav.products",
    icon: Package,
    show: (ctx) => ctx.flags.sites,
    children: [
      { id: "products.settings", to: "/w/$workspaceId/products/settings", label: "nav.search.storeSettings" },
      { id: "products.shipping", to: "/w/$workspaceId/products/shipping", label: "nav.search.shipping" },
      { id: "products.payments", to: "/w/$workspaceId/products/payments", label: "nav.search.payments", show: (ctx) => ctx.flags.storePayments },
    ],
  },
  { id: "discounts", group: "store", to: "/w/$workspaceId/discounts", label: "nav.discounts", icon: Percent, show: (ctx) => ctx.flags.sites },

  // Selling: the orders, what shoppers write, who placed the orders, and the money.
  { id: "orders", group: "selling", to: "/w/$workspaceId/orders", label: "nav.orders", icon: Receipt, show: (ctx) => ctx.flags.sites },
  { id: "messages", group: "selling", to: "/w/$workspaceId/messages", label: "nav.messages", icon: Inbox, show: (ctx) => ctx.flags.sites && ctx.flags.messages },
  { id: "shoppers", group: "selling", to: "/w/$workspaceId/shoppers", label: "nav.shoppers", icon: Contact, show: (ctx) => ctx.flags.sites && managers(ctx) },
  { id: "sales", group: "selling", to: "/w/$workspaceId/sales", label: "nav.sales", icon: TrendingUp, show: (ctx) => ctx.flags.sites },
  { id: "revenue", group: "selling", to: "/w/$workspaceId/revenue", label: "nav.revenue", icon: Coins, show: (ctx) => ctx.flags.sites && managers(ctx) },

  // Coming soon (decided 2026-12-26: together, apart from what works today): paying online, until staff open it (then its settings under Products take over), an order handed to a courier from here, the products on marketplaces too (plans/16-marketplaces.md), and the messages people send on social.
  { id: "social-messages", group: "soon", to: "/w/$workspaceId/social-messages", label: "nav.socialMessages", icon: MessageCircle, soon: { about: "channels.messages.intro" }, show: (ctx) => ctx.flags.team },
  { id: "online-payment", group: "soon", to: "/w/$workspaceId/online-payment", label: "nav.onlinePayment", icon: CreditCard, soon: { about: "catalog.onlinePayment.intro" }, show: (ctx) => ctx.flags.sites && !ctx.flags.storePayments },
  { id: "couriers", group: "soon", to: "/w/$workspaceId/couriers", label: "nav.couriers", icon: Truck, soon: { about: "catalog.couriers.intro" }, show: (ctx) => ctx.flags.sites },
  { id: "marketplaces", group: "soon", to: "/w/$workspaceId/marketplaces", label: "nav.marketplaces", icon: ShoppingBag, soon: { about: "catalog.marketplaces.intro" }, show: (ctx) => ctx.flags.sites },
];

/** The pages a person sees in this workspace, in order. */
export const pagesFor = (ctx: NavContext): WorkspacePage[] => WORKSPACE_PAGES.filter((page) => page.show(ctx));

/**
 * The one page the side menu marks as current: the deepest whose address the path is, or is under
 * (Tasks on /team/tasks, not Your team above it; Your team on a teammate's work page). Null when none.
 */
export function currentPageId(pages: readonly WorkspacePage[], workspaceId: string, pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "");
  let best: { id: string; length: number } | null = null;
  for (const page of pages) {
    const to = page.to.replace("$workspaceId", workspaceId);
    const matches = path === to || (!page.exact && path.startsWith(`${to}/`));
    if (matches && (!best || to.length > best.length)) best = { id: page.id, length: to.length };
  }
  return best?.id ?? null;
}

/** The side menu as it is drawn: the pages above the groups (Home), then each group this person sees a page of, in order. */
export function navGroupsFor(ctx: NavContext): { top: WorkspacePage[]; groups: { id: NavGroup; pages: WorkspacePage[] }[] } {
  const pages = pagesFor(ctx);
  return {
    top: pages.filter((page) => !page.group),
    groups: NAV_GROUPS.map((id) => ({ id, pages: pages.filter((page) => page.group === id) })).filter((group) => group.pages.length > 0),
  };
}
