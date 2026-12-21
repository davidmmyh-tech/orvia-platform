import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import type { MerchantOrder } from "../../shared/orders.service";

/**
 * Where an order's shopper came from (commerce/tracked-links.md): the channel and campaign of the
 * tracked link they came by, a search engine, or neither known; for an order typed in, what the merchant said. A deleted campaign keeps its name. UI only.
 */
export function OrderSourceCard({ workspaceId, source }: { workspaceId: string; source: NonNullable<MerchantOrder["source"]> }) {
  const { t } = useT();
  const { kind, channel, campaignId, campaignTitle, postId } = source;
  const where = kind === "typed" ? (channel ? t(`brief.channel.${channel}`) : null) : kind === "link" && channel ? t(postId ? "orders.order.from.post" : "orders.order.from.link", { channel: t(`brief.channel.${channel}`) }) : t(kind === "search" ? "orders.order.from.search" : "orders.order.from.direct");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("orders.order.from")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        {where && <p className="font-medium">{where}</p>}
        {campaignTitle && (
          <p>
            {t("orders.order.from.campaign")}:{" "}
            {campaignId ? (
              <Link to="/w/$workspaceId/campaigns/$campaignId" params={{ workspaceId, campaignId }} className="underline underline-offset-2">
                <bdi>{campaignTitle}</bdi>
              </Link>
            ) : (
              <bdi>{campaignTitle}</bdi>
            )}
          </p>
        )}
        {kind === "typed" && <p className="text-muted-foreground">{t("orders.order.from.typed")}</p>}
        {kind === "link" && !postId && <p className="text-muted-foreground">{t("orders.order.from.postUnknown")}</p>}
      </CardContent>
    </Card>
  );
}
