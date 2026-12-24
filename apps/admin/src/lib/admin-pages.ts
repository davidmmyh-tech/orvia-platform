/**
 * The admin's pages, in the side menu's order, and which staff role sees each (decided
 * 2026-12-21): the one list the side menu and the command search read, so a page is never offered
 * where its link is not. `children` are pages under it the search also offers. The API refuses on
 * its own; this keeps out of sight what a role cannot open. English only. Pure.
 */
import type { LucideIcon } from "lucide-react";
import { Activity, Brush, Building2, LifeBuoy, CalendarClock, CreditCard, FileText, Flag, HardDrive, KeyRound, MailX, Package, Sparkles, Store, ToggleRight, Undo2, UserCheck, Users } from "lucide-react";

export type { StaffRole } from "./session";
import type { StaffRole } from "./session";

/** Staff admins only. */
const ADMIN: readonly StaffRole[] = ["admin"];
/** Who answers support: support staff and admins (support-chat.md). */
const SUPPORT: readonly StaffRole[] = ["support", "admin"];
/**
 * A page that names no roles: the admin and editors. Mirrors the API's `UNMARKED_ROLES`
 * (modules/admin/auth), which refuses on its own: support staff see only what names them.
 */
const UNMARKED: readonly StaffRole[] = ["admin", "editor"];

export interface AdminPage {
  id: string;
  to: string;
  label: string;
  icon: LucideIcon;
  /** The search the link always carries: the page's filters, empty. */
  search?: Record<string, undefined>;
  /** Other words that find it. */
  keywords?: readonly string[];
  /** The roles that see it; none named is `UNMARKED`. */
  roles?: readonly StaffRole[];
  children?: ReadonlyArray<{ id: string; to: string; label: string; keywords?: readonly string[]; roles?: readonly StaffRole[] }>;
}

export const ADMIN_PAGES: readonly AdminPage[] = [
  {
    id: "support",
    to: "/support",
    label: "Support",
    icon: LifeBuoy,
    search: { filter: undefined },
    roles: SUPPORT,
    keywords: ["help", "conversations", "merchants"],
    children: [{ id: "support-hours", to: "/support/hours", label: "Support hours", roles: SUPPORT }],
  },
  { id: "cms", to: "/cms", label: "Content", icon: FileText, keywords: ["CMS", "legal", "contact", "landing"] },
  {
    id: "monitoring",
    to: "/monitoring",
    label: "Monitoring",
    icon: Activity,
    roles: ADMIN,
    keywords: ["server", "health"],
    children: [
      { id: "logs", to: "/logs", label: "Logs", roles: ADMIN },
      { id: "outbox", to: "/outbox", label: "Outbox", keywords: ["events", "queue"], roles: ADMIN },
    ],
  },
  { id: "staff", to: "/staff", label: "Staff", icon: Users, roles: ADMIN },
  { id: "signups", to: "/users/pending", label: "Sign-ups", icon: UserCheck, search: { email: undefined }, roles: ADMIN, keywords: ["pending", "verify"] },
  { id: "accounts", to: "/accounts", label: "Accounts", icon: Building2, search: { q: undefined }, roles: ADMIN, keywords: ["customers", "users"] },
  { id: "stores", to: "/stores", label: "Stores", icon: Store, search: { filter: undefined, q: undefined }, roles: ADMIN },
  { id: "designs", to: "/designs", label: "Design requests", icon: Brush, search: { status: undefined }, roles: ADMIN, keywords: ["custom design", "private templates"] },
  { id: "store-reports", to: "/store-reports", label: "Store reports", icon: Flag, search: { status: undefined }, roles: ADMIN, keywords: ["abuse"] },
  {
    id: "packages",
    to: "/packages",
    label: "Packages",
    icon: Package,
    roles: ADMIN,
    keywords: ["plans", "prices"],
    children: [
      { id: "add-ons", to: "/packages/add-ons", label: "Add-ons", roles: ADMIN, keywords: ["credits", "workspaces", "users"] },
      { id: "free", to: "/packages/free", label: "Free account", roles: ADMIN },
      { id: "landing-text", to: "/packages/landing-text", label: "Pricing words on the landing", roles: ADMIN },
    ],
  },
  {
    id: "ai",
    to: "/ai",
    label: "AI",
    icon: Sparkles,
    roles: ADMIN,
    keywords: ["models", "credits", "team"],
    children: [{ id: "ai-feedback", to: "/ai/feedback", label: "AI feedback", keywords: ["ratings", "reports"] }],
  },
  { id: "payments", to: "/billing/payments", label: "Payments", icon: CreditCard, search: {}, roles: ADMIN },
  { id: "refunds", to: "/billing/refunds", label: "Refunds", icon: Undo2, roles: ADMIN },
  { id: "recovery", to: "/recovery", label: "Recovery", icon: KeyRound, search: { status: undefined }, keywords: ["account recovery"] },
  { id: "suppressions", to: "/emails/suppressions", label: "Suppressions", icon: MailX, search: { email: undefined }, roles: ADMIN, keywords: ["email", "bounces"] },
  { id: "flags", to: "/flags", label: "Feature flags", icon: ToggleRight, roles: ADMIN },
  { id: "storage", to: "/storage", label: "File storage", icon: HardDrive, roles: ADMIN },
  { id: "retention", to: "/retention", label: "Data retention", icon: CalendarClock, roles: ADMIN },
];

/** Whether a staff member with this role sees it. */
export const seenBy = (role: StaffRole, item: { roles?: readonly StaffRole[] }): boolean => (item.roles ?? UNMARKED).includes(role);

/** The pages a staff member sees, in order. */
export const pagesFor = (role: StaffRole): AdminPage[] => ADMIN_PAGES.filter((page) => seenBy(role, page));
