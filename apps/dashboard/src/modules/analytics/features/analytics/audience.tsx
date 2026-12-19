import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Progress } from "@orvistra/ui/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { AudienceKind, Channel } from "../../shared/analytics.service";
import { LoadFailed, Panel } from "../../shared/parts";
import { useAnalyticsFormat } from "../../shared/use-analytics-format";
import { useAudience } from "./use-analytics";

/** The values of a gender the channels use that we have words for; any other is shown as it came. */
const GENDERS = ["female", "male", "unknown"] as const;
const isGender = (value: string): value is (typeof GENDERS)[number] => (GENDERS as readonly string[]).includes(value);

/**
 * The Audience tab (social-analytics.md, The audience): who follows one channel, from its latest
 * weekly reading, by age, gender, country and city, each as a share. A channel with nothing to
 * show says which reason it is. `channels` are the connected ones; `asked` is the page's own
 * channel filter, which this tab starts from. UI only.
 */
export function AudienceTab({ workspaceId, channels, asked }: { workspaceId: string; channels: Channel[]; asked: Channel | null }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const [picked, setPicked] = useState<Channel | null>(null);
  const channel = picked ?? (asked && channels.includes(asked) ? asked : (channels[0] ?? null));
  const audience = useAudience(workspaceId, channel);
  const name = (segment: string, kind: AudienceKind) => {
    const value = segment.toLowerCase();
    if (kind === "gender") return isGender(value) ? t(`analytics.audience.gender.${value}`) : segment;
    return kind === "country" ? format.region(segment) : segment;
  };

  return (
    <div className="space-y-4">
      <div className="w-full max-w-xs">
        <Field id="analytics-audience-channel" label={t("analytics.audience.of")}>
        <Select value={channel ?? undefined} onValueChange={(value) => setPicked(value as Channel)}>
          <SelectTrigger className="w-full" {...fieldAria("analytics-audience-channel", {})}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {channels.map((each) => (
              <SelectItem key={each} value={each}>
                {t(`brief.channel.${each}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
        </div>

      {audience.isPending ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border bg-card">
          <Loader />
        </div>
      ) : audience.isError ? (
        <LoadFailed error={audience.error} onRetry={() => void audience.refetch()} retrying={audience.isFetching} />
      ) : audience.data.kinds.length === 0 ? (
        <Alert>
          <AlertDescription>{t(`analytics.audience.${audience.data.state === "given" ? "empty" : audience.data.state}`, { channel: t(`brief.channel.${audience.data.channel}`) })}</AlertDescription>
        </Alert>
      ) : (
        <>
          <p className="text-[13px] text-muted-foreground">
            {audience.data.readOn && t("analytics.audience.readOn", { date: format.longDay(audience.data.readOn) })} {t("analytics.audience.note")}
          </p>
          <div className="grid gap-5 lg:grid-cols-2">
            {audience.data.kinds.map((kind) => (
              <Panel key={kind.kind} title={t(`analytics.audience.kind.${kind.kind}`)}>
                <ul className="space-y-3">
                  {kind.segments.map((segment) => {
                    const label = name(segment.segment, kind.kind);
                    return (
                      <li key={segment.segment} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <bdi className="truncate">{label}</bdi>
                          <span className="font-semibold tabular-nums">{format.share(segment.share)}</span>
                        </div>
                        <Progress value={segment.share * 100} aria-label={label} />
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
