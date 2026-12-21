import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Link } from "@tanstack/react-router";
import { Copy } from "lucide-react";
import { useT } from "@/lib/i18n";
import { CHANNELS } from "../../shared/channels.service";
import { useStoreLinks } from "./use-store-links";

const NO_CAMPAIGN = "none";

/**
 * The store's links to copy (commerce/tracked-links.md): one per channel, for a campaign or for
 * none, so an order says where it came from. Everyone in the workspace. UI only; see useStoreLinks.
 */
export function StoreLinksCard({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const { links, campaigns, campaignId, pick, copied, copy } = useStoreLinks(workspaceId);
  const name = (channel: (typeof CHANNELS)[number]) => t(`brief.channel.${channel}`);

  const body = () => {
    if (links.isPending) return <p role="status" className="text-sm text-muted-foreground">{t("channels.links.loading")}</p>;
    if (links.isError)
      return (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t("channels.links.loadFailed")}
            <Button variant="outline" size="sm" onClick={() => void links.refetch()}>
              {t("channels.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      );
    return (
      <ul className="divide-y">
        {CHANNELS.map((channel) => {
          const url = links.data.links.find((link) => link.channel === channel)?.url;
          return url ? (
            <li key={channel} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold">{name(channel)}</h3>
                <p dir="ltr" className="text-start text-sm break-all text-muted-foreground select-all">
                  {url}
                </p>
              </div>
              <Button variant="outline" size="sm" aria-label={t("channels.links.copy.label", { channel: name(channel) })} onClick={() => void copy(channel, url)}>
                <Copy aria-hidden />
                {t("channels.links.copy")}
              </Button>
            </li>
          ) : null;
        })}
      </ul>
    );
  };

  return (
    <section aria-labelledby="store-links-title">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="store-links-title" className="text-lg font-semibold">
              {t("channels.links.title")}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {links.data?.public === false ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xl text-sm">{t("channels.links.notPublic")}</p>
              <Button asChild variant="outline" size="sm">
                <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
                  {t("channels.links.store")}
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="max-w-xl space-y-1 text-sm">
                <p>{t("channels.links.intro")}</p>
                <p className="text-muted-foreground">{t("channels.links.posts")}</p>
              </div>
              {campaigns.isError && <p className="text-sm text-muted-foreground">{t("channels.links.campaign.failed")}</p>}
              {campaigns.data && campaigns.data.campaigns.length > 0 && (
                <Field id="store-links-campaign" label={t("channels.links.campaign")}>
                  <Select value={campaignId ?? NO_CAMPAIGN} onValueChange={(value) => pick(value === NO_CAMPAIGN ? null : value)}>
                    <SelectTrigger {...fieldAria("store-links-campaign", {})} className="w-full sm:max-w-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CAMPAIGN}>{t("channels.links.campaign.none")}</SelectItem>
                      {campaigns.data.campaigns.map((campaign) => (
                        <SelectItem key={campaign.id} value={campaign.id}>
                          <bdi>{campaign.title}</bdi>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {body()}
              {/* The line keeps its place, so the answer to Copy moves nothing. */}
              <p role="status" className="min-h-5 text-sm text-muted-foreground">
                {copied && t(copied.ok ? "channels.links.copied" : "channels.links.copyFailed", { channel: name(copied.channel) })}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
