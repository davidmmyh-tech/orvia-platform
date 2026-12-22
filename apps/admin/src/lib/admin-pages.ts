/**
 * The admin's pages, in the side menu's order, and which staff role sees each (decided
 * 2026-12-21): the one list the side menu and the command search read, so a page is never offered
 * where its link is not. `children` are pages under it the search also offers. The API refuses on
 * its own; this keeps out of sight what an editor cannot open. English only. Pure.
 */
import type { LucideIcon } from "lucide-react";
import { Activity, Building2, CalendarClock, CreditCard, FileText, Flag, HardDrive, KeyRound, MailX, Package, Sparkles, Store, ToggleRight, Undo2, UserCheck, Users } from "lucide-react";

export type StaffRole = "admin" | "editor";

export interface AdminPage {
  id: string;
  to: string;
  label: string;
  icon: LucideIcon;
  /** The search the link always carries: the page's filters, empty. */
  search?: Record<string, undefined>;
  /** Other words that find it. */
  keywords?: readonly string[];
  /** Only for staff admins; editors do not see it. */
  adminOnly?: boolean;
  children?: ReadonlyArray<{ id: string; to: string; label: string; keywords?: readonly string[]; adminOnly?: boolean }>;
}

export const ADMIN_PAGES: readonly AdminPage[] = [
  { id: "cms", to: "/cms", label: "Content", icon: FileText, keywords: ["CMS", "legal", "contact", "landing"] },
  {
    id: "monitoring",
    to: "/monitoring",
    label: "Monitoring",
    icon: Activity,
    adminOnly: true,
    keywords: ["server", "health"],
    children: [
      { id: "logs", to: "/logs", label: "Logs", adminOnly: true },
      { id: "outbox", to: "/outbox", label: "Outbox", keywords: ["events", "queue"], adminOnly: true },
    ],
  },
  { id: "staff", to: "/staff", label: "Staff", icon: Users, adminOnly: true },
  { id: "signups", to: "/users/pending", label: "Sign-ups", icon: UserCheck, search: { email: undefined }, adminOnly: true, keywords: ["pending", "verify"] },
  { id: "accounts", to: "/accounts", label: "Accounts", icon: Building2, search: { q: undefined }, adminOnly: true, keywords: ["customers", "users"] },
  { id: "stores", to: "/stores", label: "Stores", icon: Store, search: { filter: undefined, q: undefined }, adminOnly: true },
  { id: "store-reports", to: "/store-reports", label: "Store reports", icon: Flag, search: { status: undefined }, adminOnly: true, keywords: ["abuse"] },
  {
    id: "packages",
    to: "/packages",
    label: "Packages",
    icon: Package,
    adminOnly: true,
    keywords: ["plans", "prices"],
    children: [
      { id: "add-ons", to: "/packages/add-ons", label: "Add-ons", adminOnly: true, keywords: ["credits", "workspaces", "users"] },
      { id: "free", to: "/packages/free", label: "Free account", adminOnly: true },
      { id: "landing-text", to: "/packages/landing-text", label: "Pricing words on the landing", adminOnly: true },
    ],
  },
  {
    id: "ai",
    to: "/ai",
    label: "AI",
    icon: Sparkles,
    adminOnly: true,
    keywords: ["models", "credits", "team"],
    children: [{ id: "ai-feedback", to: "/ai/feedback", label: "AI feedback", keywords: ["ratings", "reports"] }],
  },
  { id: "payments", to: "/billing/payments", label: "Payments", icon: CreditCard, search: {}, adminOnly: true },
  { id: "refunds", to: "/billing/refunds", label: "Refunds", icon: Undo2, adminOnly: true },
  { id: "recovery", to: "/recovery", label: "Recovery", icon: KeyRound, search: { status: undefined }, keywords: ["account recovery"] },
  { id: "suppressions", to: "/emails/suppressions", label: "Suppressions", icon: MailX, search: { email: undefined }, adminOnly: true, keywords: ["email", "bounces"] },
  { id: "flags", to: "/flags", label: "Feature flags", icon: ToggleRight, adminOnly: true },
  { id: "storage", to: "/storage", label: "File storage", icon: HardDrive, adminOnly: true },
  { id: "retention", to: "/retention", label: "Data retention", icon: CalendarClock, adminOnly: true },
];

/** Whether a staff member with this role sees it. */
export const seenBy = (role: StaffRole, item: { adminOnly?: boolean }): boolean => !item.adminOnly || role === "admin";

/** The pages a staff member sees, in order. */
export const pagesFor = (role: StaffRole): AdminPage[] => ADMIN_PAGES.filter((page) => seenBy(role, page));
