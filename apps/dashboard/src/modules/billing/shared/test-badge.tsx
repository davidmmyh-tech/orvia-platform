import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";

/** Marks anything paid through the simulator: no money moved. */
export function TestBadge({ simulated }: { simulated: boolean }) {
  const { t } = useT();
  return simulated ? <Badge variant="warn">{t("billing.test")}</Badge> : null;
}
