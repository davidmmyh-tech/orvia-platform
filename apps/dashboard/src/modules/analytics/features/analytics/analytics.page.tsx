import { DatePicker } from "@orvistra/ui/app/date-picker";
import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { type AnalyticsSearch, chosenPeriod, PERIODS, scopeOf, type Tab, TABS } from "../../shared/analytics-search";
import type { Channel, Period } from "../../shared/analytics.service";
import { codeOf, LoadFailed } from "../../shared/parts";
import { useAnalyticsFormat } from "../../shared/use-analytics-format";
import { AudienceTab } from "./audience";
import { CampaignsTab } from "./campaigns";
import { OverviewTab } from "./overview";
import { PostsTab } from "./posts";
import { useAnalytics } from "./use-analytics";

const CUSTOM = "custom";
const ALL = "all";

/**
 * The analytics page (social-analytics.md, The pages): a period and a channel that every part
 * follows, kept in the address (`search`, changed through `onSearch`), and four tabs. Members
 * read; the owner and admins (`canManage`) ask for a refresh or for a failed history again. UI
 * only; see useAnalytics.
 */
export function AnalyticsPage({ workspaceId, canManage, search, onSearch }: { workspaceId: string; canManage: boolean; search: AnalyticsSearch; onSearch: (next: AnalyticsSearch) => void }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const scope = scopeOf(search);
  const { overview, refresh, refreshing, refreshed, refreshError, importAgain, importingChannel, importError } = useAnalytics(workspaceId, scope);
  const period = chosenPeriod(search);
  // Two days being chosen: they reach the address, and the API, once both are there.
  const [choosing, setChoosing] = useState(period === CUSTOM);
  const [days, setDays] = useState({ from: search.from ?? "", to: search.to ?? "" });
  const setDay = (next: { from: string; to: string }) => {
    setDays(next);
    if (next.from && next.to) onSearch({ ...search, period: undefined, from: next.from, to: next.to });
  };
  const setPeriod = (value: string) => {
    setChoosing(value === CUSTOM);
    if (value !== CUSTOM) onSearch({ ...search, from: undefined, to: undefined, period: value as Period });
  };
  const name = (channel: Channel) => t(`brief.channel.${channel}`);

  const header = (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("analytics.title")}</h1>
        <p className="max-w-xl text-muted-foreground">{t("analytics.intro")}</p>
      </div>
      {canManage && overview.data && overview.data.channels.length > 0 && (
        <div className="flex flex-col items-end gap-1 text-end">
          <Button variant="outline" loading={refreshing} disabled={overview.data.refreshAt !== null} onClick={refresh}>
            <RefreshCw aria-hidden />
            {t("analytics.refresh")}
          </Button>
          {/* Its place is kept, so the page does not move when it comes. */}
          <p role="status" className="min-h-5 max-w-64 text-[13px] text-muted-foreground">
            {refreshError ? <span className="font-semibold text-error">{t(`error.${refreshError}` as never)}</span> : overview.data.refreshAt ? t(refreshed ? "analytics.refresh.asked" : "analytics.refresh.wait", { time: format.time(overview.data.refreshAt) }) : ""}
          </p>
        </div>
      )}
    </header>
  );

  if (overview.isPending) return <PageLoader />;
  const failure = overview.isError ? codeOf(overview.error) : null;
  // A range the API refuses is the person's to change: the controls stay, with why under them.
  const badRange = failure === "analytics_range";
  if (failure && !badRange) {
    return (
      <div className="space-y-5">
        {header}
        {failure === "social_closed" ? (
          <Alert>
            <AlertDescription>{t("error.social_closed")}</AlertDescription>
          </Alert>
        ) : (
          <LoadFailed error={overview.error} onRetry={() => void overview.refetch()} retrying={overview.isFetching} />
        )}
      </div>
    );
  }

  const data = overview.data;
  if (data && data.channels.length === 0) {
    return (
      <div className="space-y-5">
        {header}
        <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-12 text-center">
          <h2 className="font-display text-[17px] font-semibold">{t("analytics.none.title")}</h2>
          <p className="max-w-md text-sm text-muted-foreground">{t("analytics.none.body")}</p>
          <Button asChild>
            <Link to="/w/$workspaceId/channels" params={{ workspaceId }} search={{}}>
              {t("analytics.openChannels")}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const channels = data?.channels ?? [];
  const tab: Tab = search.tab ?? "overview";
  return (
    <div className="space-y-5">
      {header}

      {channels.map((channel) => {
        if (channel.state === "reconnect_needed")
          return (
            <Alert key={channel.channel} variant="warning">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                {t("analytics.reconnect", { channel: name(channel.channel) })}
                <Button asChild variant="outline" size="sm">
                  <Link to="/w/$workspaceId/channels" params={{ workspaceId }} search={{}}>
                    {t("analytics.openChannels")}
                  </Link>
                </Button>
              </AlertDescription>
            </Alert>
          );
        if (channel.historyState === "waiting" || channel.historyState === "importing")
          return (
            <Alert key={channel.channel}>
              <AlertDescription>{t("analytics.history.coming", { channel: name(channel.channel) })}</AlertDescription>
            </Alert>
          );
        if (channel.historyState === "failed")
          return (
            <Alert key={channel.channel} variant="warning">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {t("analytics.history.failed", { channel: name(channel.channel) })} {!canManage && t("analytics.history.failed.who")}
                </span>
                {canManage && (
                  <Button variant="outline" size="sm" loading={importingChannel === channel.channel} onClick={() => importAgain(channel.channel)}>
                    {t("analytics.retry")}
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          );
        return null;
      })}
      {importError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`error.${importError}` as never)}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-start gap-3">
        <div className="w-44">
          <Field id="analytics-period" label={t("analytics.period")}>
            <Select value={choosing ? CUSTOM : period} onValueChange={setPeriod}>
              <SelectTrigger className="w-full" {...fieldAria("analytics-period", {})}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODS.map((each) => (
                  <SelectItem key={each} value={each}>
                    {t(`analytics.period.${each}`)}
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM}>{t("analytics.period.custom")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        {choosing && (
          <>
            <Field id="analytics-from" label={t("analytics.period.from")}>
              <DatePicker id="analytics-from" value={days.from} max={days.to || undefined} onChange={(from) => setDay({ ...days, from })} />
            </Field>
            <Field id="analytics-to" label={t("analytics.period.to")} error={badRange ? { message: "error.analytics_range" } : undefined}>
              <DatePicker value={days.to} min={days.from || undefined} onChange={(to) => setDay({ ...days, to })} {...fieldAria("analytics-to", { error: badRange ? { message: "error.analytics_range" } : undefined })} />
            </Field>
          </>
        )}
        <div className="w-44">
          <Field id="analytics-channel" label={t("analytics.channel")}>
            <Select value={search.channel ?? ALL} onValueChange={(value) => onSearch({ ...search, channel: value === ALL ? undefined : (value as Channel) })}>
              <SelectTrigger className="w-full" {...fieldAria("analytics-channel", {})}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("analytics.channel.all")}</SelectItem>
                {channels.map((channel) => (
                  <SelectItem key={channel.channel} value={channel.channel}>
                    {name(channel.channel)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </div>

      {data && !badRange && (
        <Tabs value={tab} onValueChange={(value) => onSearch({ ...search, tab: value as Tab })} aria-busy={overview.isFetching}>
          <TabsList aria-label={t("analytics.tabs")}>
            {TABS.map((each) => (
              <TabsTrigger key={each} value={each}>
                {t(`analytics.tab.${each}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="overview">
            <OverviewTab workspaceId={workspaceId} scope={scope} overview={data} />
          </TabsContent>
          <TabsContent value="posts">
            <PostsTab workspaceId={workspaceId} scope={scope} />
          </TabsContent>
          <TabsContent value="audience">
            <AudienceTab workspaceId={workspaceId} channels={channels.map((channel) => channel.channel)} asked={search.channel ?? null} />
          </TabsContent>
          <TabsContent value="campaigns">
            <CampaignsTab workspaceId={workspaceId} scope={scope} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
