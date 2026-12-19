import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import type { Campaign } from "./campaigns.service";

const TONE = { draft: "off", preparing: "info", created: "ok" } as const satisfies Record<Campaign["state"], string>;

/** A campaign's state as the API answers it (ai-and-chat.md, Campaigns): a draft, being prepared, or created. */
export function CampaignStateBadge({ state }: { state: Campaign["state"] }) {
  const { t } = useT();
  return (
    <Badge variant={TONE[state]} className="shrink-0">
      {t(`campaigns.state.${state}`)}
    </Badge>
  );
}
