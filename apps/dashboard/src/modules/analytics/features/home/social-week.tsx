import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { HomeEmpty, HomeFailed, HomeLink, HomeLoading, HomeSection } from "@/lib/home/home-parts";
import { useT } from "@/lib/i18n";
import { overviewQuery } from "../../shared/analytics-queries";
import type { Scope, TileMetric } from "../../shared/analytics.service";
import { TileCard } from "../../shared/tile-card";

/** The home's week, the Overview tab's own read for it. */
const WEEK: Scope = { period: "7d" };
/** The numbers the home shows, of those the overview answers. */
export const HOME_METRICS = ["followers", "reach", "engagements", "engagementRate"] as const satisfies readonly TileMetric[];

/**
 * On a workspace's home (workspace-home.md): the social channels' last 7 days beside the 7 before,
 * from the analytics overview's own answer. With no channel connected, the way to connect one. UI only.
 */
export function SocialWeek({ workspaceId, className }: { workspaceId: string; className?: string }) {
  const { t } = useT();
  const overview = useQuery(overviewQuery(workspaceId, WEEK));

  return (
    <HomeSection
      className={className}
      title={t("home.social.title")}
      action={
        <HomeLink to="/w/$workspaceId/analytics" params={{ workspaceId }}>
          {t("home.social.see")}
        </HomeLink>
      }
    >
      {overview.isPending ? (
        <HomeLoading label={t("home.social.loading")} className="min-h-36" />
      ) : overview.isError ? (
        <HomeFailed what={t("home.social.failed")} error={overview.error} retry={() => void overview.refetch()} />
      ) : overview.data.channels.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card">
          <HomeEmpty
            text={t("home.social.none")}
            hint={t("home.social.none.hint")}
            action={
              <Button asChild variant="outline">
                <Link to="/w/$workspaceId/channels" params={{ workspaceId }}>
                  {t("home.social.connect")}
                </Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {HOME_METRICS.map((metric) => overview.data.tiles.find((tile) => tile.metric === metric)).map((tile) => tile && <TileCard key={tile.metric} tile={tile} range={overview.data.range} />)}
        </div>
      )}
    </HomeSection>
  );
}
