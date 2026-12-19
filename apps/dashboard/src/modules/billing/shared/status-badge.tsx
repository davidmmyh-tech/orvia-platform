/** A subscription's status as a badge, one tone per status (design skill, Status tones). */
import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import type { Subscription } from "./billing.service";

const TONE = { pending_payment: "info", active: "ok", past_due: "warn", canceled: "off" } as const;

export function SubscriptionStatusBadge({ status }: { status: Subscription["status"] }) {
  const { t } = useT();
  return <Badge variant={TONE[status]}>{t(`billing.status.${status}`)}</Badge>;
}
