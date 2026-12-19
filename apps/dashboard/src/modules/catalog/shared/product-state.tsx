import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import type { ProductState } from "./catalog.service";

const TONE = { draft: "off", ready: "info", published: "ok" } as const satisfies Record<ProductState, string>;

/** A product's state as a badge: archived first, since an archived product is shown nowhere whatever else it is. UI only. */
export function ProductStateBadge({ state, archived }: { state: ProductState; archived: boolean }) {
  const { t } = useT();
  const text = archived ? t("catalog.state.archived") : t(`catalog.state.${state}`);
  return (
    <Badge variant={archived ? "off" : TONE[state]} aria-label={`${t("catalog.state.label")}: ${text}`}>
      {text}
    </Badge>
  );
}
