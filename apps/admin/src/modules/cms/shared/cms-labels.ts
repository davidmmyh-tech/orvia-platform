import type { ContentKey } from "@orvia/content/schemas";
import type { MessageKey } from "@/lib/i18n";
import type { LandingDeploy } from "./cms.service";

export const ENTRY_LABELS: Record<ContentKey, MessageKey> = {
  landing: "cms.entry.landing",
  pricing: "cms.entry.pricing",
  contact: "cms.entry.contact",
  "legal.privacy": "cms.entry.legal.privacy",
  "legal.terms": "cms.entry.legal.terms",
};

export const DEPLOY_STATUS_LABELS: Record<LandingDeploy["status"], MessageKey> = {
  queued: "cms.deploys.status.queued",
  running: "cms.deploys.status.running",
  succeeded: "cms.deploys.status.succeeded",
  failed: "cms.deploys.status.failed",
  skipped: "cms.deploys.status.skipped",
};

/** Text for a deploy's errorCode: `hook_timeout`, `hook_unreachable` or `hook_status_<status>`. */
export function deployReason(errorCode: string): { key: MessageKey; values?: Record<string, string> } {
  if (errorCode === "hook_timeout" || errorCode === "hook_unreachable") return { key: `cms.deploys.reason.${errorCode}` };
  const status = /^hook_status_(\d{3})$/.exec(errorCode)?.[1];
  return status ? { key: "cms.deploys.reason.status", values: { status } } : { key: "cms.deploys.reason.unknown" };
}
