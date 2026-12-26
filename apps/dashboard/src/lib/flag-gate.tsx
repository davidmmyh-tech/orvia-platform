import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ReactNode } from "react";
import { type FlagName, useFlag } from "./flags";
import { useT } from "./i18n";

/** Why a feature is off: the same words as the API's refusal (`errors` catalog). */
const CLOSED = {
  customer_signup: "error.signup_closed",
  customer_invites: "error.invites_closed",
  account_recovery: "error.recovery_closed",
  customer_subscriptions: "error.subscriptions_closed",
  add_ons: "error.add_ons_closed",
  sites: "error.sites_closed",
  ai_chat: "error.ai_chat_closed",
  ai_feedback: "error.ai_feedback_closed",
  workspace_brief: "error.brief_closed",
  brand_assets: "error.files_closed",
  ai_media: "error.ai_media_closed",
  ai_video: "error.ai_video_closed",
  agents: "error.team_closed",
  social_publishing: "error.social_closed",
  store_payments: "error.store_payments_closed",
  site_pages: "error.site_pages_closed",
  own_domains: "error.own_domains_closed",
  store_messages: "error.store_messages_closed",
  support_chat: "error.support_closed",
  custom_designs: "error.designs_closed",
} as const satisfies Record<FlagName, string>;

/**
 * An action (`children`) while its feature is on. Off, a disabled button with the same `label`
 * and why. UI only: the API refuses on its own.
 */
export function FlagGate({
  flag,
  label,
  children,
}: {
  flag: FlagName;
  label: ReactNode;
  children: ReactNode;
}) {
  const { t } = useT();
  if (useFlag(flag)) return children;
  return (
    <div className="flex flex-col items-end gap-1 text-end">
      <Button disabled>{label}</Button>
      <p className="max-w-64 text-[13px] text-muted-foreground">{t(CLOSED[flag])}</p>
    </div>
  );
}

/** A page's main action while its feature is on (`children`); off, a notice in its place. */
export function FlagClosed({ flag, children }: { flag: FlagName; children: ReactNode }) {
  const { t } = useT();
  if (useFlag(flag)) return children;
  return (
    <Alert>
      <AlertDescription>{t(CLOSED[flag])}</AlertDescription>
    </Alert>
  );
}
