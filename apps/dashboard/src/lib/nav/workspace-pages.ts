/**
 * The workspace's pages, in the side menu's order, and who sees each (decided 2026-12-21): the one
 * list the side menu and the command search read, so a page is never offered where its link is
 * not. A page's `sections` are the places inside it the search can open directly (a tab, a group).
 * The API refuses on its own; this only keeps what a person cannot use out of sight. Pure.
 */
import type { LucideIcon } from "lucide-react";
import { BarChart3, CalendarDays, Coins, Contact, Files, Globe, House, ListChecks, Megaphone, MessagesSquare, Package, Palette, Percent, Receipt, Share2, Store, TrendingUp, Users } from "lucide-react";
import type { MessageKey } from "../i18n";

/** What decides what a person sees in a workspace: the flags staff set, and their role in its account. */
export interface NavContext {
  role: "owner" | "admin" | "member" | undefined;
  flags: { team: boolean; publishing: boolean; brief: boolean; brand: boolean; sites: boolean };
}

export interface PageSection {
  id: string;
  label: MessageKey;
  search: Record<string, string>;
}

export interface WorkspacePage {
  id: string;
  to: string;
  label: MessageKey;
  icon: LucideIcon;
  /** Current only on the page itself, not on the pages under it (Home: every page's path starts with it). */
  exact?: boolean;
  /** What the link always carries (a page whose search has defaults). */
  search?: Record<string, string>;
  /** Other words that find it, in the search. */
  keywords?: readonly MessageKey[];
  /** Pages under it the search also offers; the side menu does not list them. */
  children?: ReadonlyArray<Omit<WorkspacePage, "icon" | "children" | "show"> & { show?: (ctx: NavContext) => boolean }>;
  sections?: readonly PageSection[];
  show: (ctx: NavContext) => boolean;
}

const managers = (ctx: NavContext) => ctx.role === "owner" || ctx.role === "admin";
const always = () => true;

export const WORKSPACE_PAGES: readonly WorkspacePage[] = [
  { id: "home", to: "/w/$workspaceId", label: "nav.home", icon: House, exact: true, show: always },
  { id: "chat", to: "/w/$workspaceId/chat", label: "nav.chat", icon: MessagesSquare, show: always },
  { id: "campaigns", to: "/w/$workspaceId/campaigns", label: "nav.campaigns", icon: Megaphone, show: always },
  { id: "team", to: "/w/$workspaceId/team", label: "nav.team", icon: Users, show: (ctx) => ctx.flags.team },
  {
    id: "tasks",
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
  { id: "calendar", to: "/w/$workspaceId/calendar", label: "nav.calendar", icon: CalendarDays, show: (ctx) => ctx.flags.team },
  { id: "channels", to: "/w/$workspaceId/channels", label: "nav.channels", icon: Share2, show: (ctx) => ctx.flags.team && ctx.flags.publishing },
  {
    id: "analytics",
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
  { id: "brief", to: "/w/$workspaceId/brief", label: "nav.brief", icon: Store, show: (ctx) => ctx.flags.brief },
  { id: "brand", to: "/w/$workspaceId/brand", label: "nav.brand", icon: Palette, show: (ctx) => ctx.flags.brand },
  {
    id: "website",
    to: "/w/$workspaceId/website",
    label: "nav.website",
    icon: Globe,
    show: (ctx) => ctx.flags.sites,
    children: [
      { id: "website.editor", to: "/w/$workspaceId/website/editor", label: "nav.search.websiteEditor" },
      { id: "website.pages", to: "/w/$workspaceId/website/pages", label: "nav.search.websitePages" },
      { id: "website.templates", to: "/w/$workspaceId/website/templates", label: "nav.search.websiteTemplates" },
    ],
  },
  {
    id: "products",
    to: "/w/$workspaceId/products",
    label: "nav.products",
    icon: Package,
    show: (ctx) => ctx.flags.sites,
    children: [
      { id: "products.settings", to: "/w/$workspaceId/products/settings", label: "nav.search.storeSettings" },
      { id: "products.shipping", to: "/w/$workspaceId/products/shipping", label: "nav.search.shipping" },
      { id: "products.payments", to: "/w/$workspaceId/products/payments", label: "nav.search.payments" },
    ],
  },
  { id: "orders", to: "/w/$workspaceId/orders", label: "nav.orders", icon: Receipt, show: (ctx) => ctx.flags.sites },
  { id: "sales", to: "/w/$workspaceId/sales", label: "nav.sales", icon: TrendingUp, show: (ctx) => ctx.flags.sites },
  { id: "revenue", to: "/w/$workspaceId/revenue", label: "nav.revenue", icon: Coins, show: (ctx) => ctx.flags.sites && managers(ctx) },
  { id: "discounts", to: "/w/$workspaceId/discounts", label: "nav.discounts", icon: Percent, show: (ctx) => ctx.flags.sites },
  { id: "shoppers", to: "/w/$workspaceId/shoppers", label: "nav.shoppers", icon: Contact, show: (ctx) => ctx.flags.sites && managers(ctx) },
  { id: "files", to: "/w/$workspaceId/files", label: "nav.files", icon: Files, show: (ctx) => ctx.flags.brand },
];

/** The pages a person sees in this workspace, in order. */
export const pagesFor = (ctx: NavContext): WorkspacePage[] => WORKSPACE_PAGES.filter((page) => page.show(ctx));
