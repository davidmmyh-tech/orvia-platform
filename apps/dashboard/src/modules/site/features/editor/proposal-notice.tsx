import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { RateOutput } from "@/lib/feedback/rate-output";
import { useT } from "@/lib/i18n";
import type { SiteFill } from "../../shared/site.service";
import type { Template } from "../../shared/template";
import { proposedByGroup } from "./fill.schema";
import { videosText } from "./fill-texts";
import type { SiteFillState } from "./use-site-fill";

/**
 * A proposal that waits (sites/fill.md), at the top of the settings panel beside the preview that
 * shows it: what it would change, and the two answers. The store shows none of it until Approve.
 * UI only.
 */
export function ProposalNotice({
  workspaceId,
  template,
  proposal,
  fill,
  showLive,
  onShowLive,
  onAgain,
}: {
  workspaceId: string;
  template: Template;
  proposal: SiteFill;
  fill: SiteFillState;
  /** The preview shows the store as it is, not the proposal. */
  showLive: boolean;
  onShowLive: (live: boolean) => void;
  onAgain: () => void;
}) {
  const { t, locale } = useT();
  return (
    <Alert>
      <AlertDescription className="space-y-4">
        <p>
          <span className="font-semibold text-foreground">{t("site.proposal.title")}</span>{" "}
          {t(showLive ? "site.proposal.bodyLive" : "site.proposal.body")}{" "}
          {proposal.picturesAsked > 0 &&
            `${t("site.fill.pictures.made", { made: proposal.pictures, asked: proposal.picturesAsked })} `}
          {videosText(proposal, t).map((part) => `${part} `)}
          {t("site.fill.creditsUsed", { credits: proposal.credits })}
        </p>
        <div>
          <p>{t("site.proposal.changes")}</p>
          <ul className="list-disc ps-5">
            {proposedByGroup(template, proposal.proposed ?? {}, locale).map((group) => (
              <li key={group.group}>
                {t("site.proposal.group", {
                  group: group.group,
                  settings: group.settings.join(locale === "ar" ? "، " : ", "),
                })}
              </li>
            ))}
          </ul>
        </div>
        {fill.decideError != null && (
          <p role="alert" className="text-destructive">
            {t("site.proposal.failed")} {t(errorKeyOf(fill.decideError))}
          </p>
        )}
        <div className="grid w-full grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            loading={fill.deciding === "approve"}
            disabled={fill.deciding === "discard"}
            onClick={() => fill.decide("approve")}
          >
            {t("site.proposal.approve")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={fill.deciding === "discard"}
            disabled={fill.deciding === "approve"}
            onClick={() => fill.decide("discard")}
          >
            {t("site.proposal.discard")}
          </Button>
        </div>
        <div className="-mx-2 flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-pressed={showLive}
            onClick={() => onShowLive(!showLive)}
          >
            {t(showLive ? "site.proposal.showProposal" : "site.proposal.showLive")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={fill.deciding !== null}
            onClick={onAgain}
          >
            {t("site.fill.again")}
          </Button>
        </div>
        <RateOutput workspaceId={workspaceId} kind="site_fill" outputId={proposal.id} />
      </AlertDescription>
    </Alert>
  );
}
