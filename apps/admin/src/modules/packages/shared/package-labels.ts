/**
 * Words and badge tones for packages: statuses, regions, periods, limits, and what publishing still
 * needs. English only: the admin has no catalogs.
 */
import type { BillingPeriod, PriceRegion } from "@orvistra/content/billing";
import type { PackageStatus } from "./packages.service";

export const STATUS_LABELS: Record<PackageStatus, string> = { draft: "Draft", active: "Active", archived: "Archived" };
export const STATUS_TONE: Record<PackageStatus, "off" | "ok" | "warn"> = { draft: "off", active: "ok", archived: "warn" };

export type PackageKind = "marketing" | "website" | "bundle" | "none";
export const KIND_LABELS: Record<PackageKind, string> = { marketing: "Marketing", website: "Website", bundle: "Marketing and website", none: "Nothing included" };
export const KIND_TONE: Record<PackageKind, "ok" | "info" | "warn"> = { marketing: "ok", website: "info", bundle: "ok", none: "warn" };

export const REGION_LABELS: Record<PriceRegion, string> = { egypt: "Egypt (EGP)", global: "Other countries (USD)" };

export const PERIOD_LABELS: Record<BillingPeriod, string> = { month_1: "1 month", month_3: "3 months", month_6: "6 months", month_12: "12 months" };

export const LIMIT_LABELS = { users: "Users", workspaces: "Workspaces", aiCredits: "AI credits a month", storageMb: "Storage (MB)" } as const;

/** What publishing still needs, by the API's field path. */
export function missingLabel(path: string): string {
  const labels: Record<string, string> = {
    "name.en": "Name in English",
    "name.ar": "Name in Arabic",
    "description.en": "Description in English",
    "description.ar": "Description in Arabic",
    "limits.users": "Users limit",
    "limits.workspaces": "Workspaces limit",
    "limits.aiCredits": "AI credits limit",
    "limits.storageMb": "Storage limit",
    kind: "Marketing or at least one website covered (a package must include one)",
    "prices.egypt": "A price for Egypt",
    "prices.global": "A price for other countries",
    "card.features": "A feature on the landing card",
    "card.cta.en": "Button text in English",
    "card.cta.ar": "Button text in Arabic",
  };
  const feature = /^card\.features\.(\d+)\.(en|ar)$/.exec(path);
  if (feature) return `Feature ${String(Number(feature[1]) + 1)} in ${feature[2] === "en" ? "English" : "Arabic"}`;
  return labels[path] ?? path;
}
