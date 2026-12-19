import { errorKeyOf } from "@orvistra/api-client/form";
import { formatNumber } from "@orvistra/content";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { useT } from "@/lib/i18n";
import type { LineFeature, LineOffer, Lines } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { BuyLineDialog } from "./buy-line.dialog";
import { hasLines } from "./lines.rules";
import { useLines } from "./use-lines";

type Buyable = LineOffer & { monthlyPrice: number; charge: NonNullable<LineOffer["charge"]> };
const buyable = (offer: LineOffer): offer is Buyable =>
  offer.unavailable === null && offer.monthlyPrice !== null && offer.charge !== null;

type Props = {
  accountId: string;
  isOwner: boolean;
  /** Opens the workspace slot's dialog (`?buy=workspaces`, from "Buy more" at the limit). */
  buy?: boolean;
  onBuyClosed?: () => void;
};

/**
 * The bill as a list of workspaces (billing/renewing-lines.md): the paid slots and who uses each,
 * one more for the owner to buy, the next renewal with a tick for each workspace, and the locked
 * workspaces with a way back. Everyone in the account reads it; only the owner acts. UI only.
 */
export function LinesSection({ accountId, isOwner, buy = false, onBuyClosed }: Props) {
  const { t } = useT();
  const page = useLines(accountId);
  const { lines, sites } = page;

  if (lines.isPending) {
    return <Loader label={t("billing.lines.loading")} className="min-h-40 justify-center" />;
  }
  if (lines.error) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t(errorKeyOf(lines.error))}
          <Button variant="outline" size="sm" onClick={() => lines.refetch()}>
            {t("common.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  const data = lines.data;
  // "Buy more" led here, but a slot is not on sale now: say so rather than nothing.
  const notOnSale =
    buy &&
    isOwner &&
    !(
      data.open &&
      data.paymentsOpen &&
      data.offers.some((o) => o.feature === "workspaces" && buyable(o))
    );
  if (!hasLines(data) && !notOnSale) return null;
  const features: LineFeature[] = sites ? ["workspaces", "websites"] : ["workspaces"];
  // With no plan there is nothing to unlock into: a plan brings the workspaces back (trial-and-limits.md).
  const noPlan = data.offers.every((offer) => offer.unavailable === "no_subscription");

  return (
    <div id="lines" className="space-y-4">
      <h2 className="font-semibold">{t("billing.lines.title")}</h2>
      {notOnSale && (
        <Alert>
          <AlertDescription>{t("billing.addOns.notOnSale")}</AlertDescription>
        </Alert>
      )}
      {/* Kept above what the owner acts on, so a refusal moves nothing under the pointer. */}
      {page.error != null && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(errorKeyOf(page.error))}</AlertDescription>
        </Alert>
      )}
      {features.map((feature) => (
        <Slots
          key={feature}
          accountId={accountId}
          isOwner={isOwner}
          feature={feature}
          data={data}
          startOpen={buy && feature === "workspaces"}
          onBuyClosed={onBuyClosed}
        />
      ))}
      {data.locked.length > 0 && (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <h3 className="font-semibold">{t("billing.lines.locked.title")}</h3>
            <p className="text-[13px] text-muted-foreground">
              {noPlan
                ? t("billing.lines.locked.noPlan")
                : isOwner
                  ? t("billing.lines.locked.owner")
                  : t("billing.lines.locked.other")}
            </p>
            <ul className="divide-y rounded-md border">
              {data.locked.map((workspace) => (
                <li
                  key={workspace.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3"
                >
                  <span className="font-medium">{workspace.name}</span>
                  {isOwner && !noPlan && (
                    <Button
                      variant="outline"
                      size="sm"
                      loading={page.unlock.isPending && page.unlock.variables === workspace.id}
                      disabled={page.unlock.isPending}
                      onClick={() => page.unlock.mutate(workspace.id)}
                    >
                      {t("billing.lines.unlock")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {data.renewal && <Renewal page={page} isOwner={isOwner} />}
    </div>
  );
}

/** One kind of line: what the plan covers, each paid slot with who uses it, and one more to buy. */
function Slots({
  accountId,
  isOwner,
  feature,
  data,
  startOpen,
  onBuyClosed,
}: {
  accountId: string;
  isOwner: boolean;
  feature: LineFeature;
  data: Lines;
  startOpen: boolean;
  onBuyClosed?: () => void;
}) {
  const { t, locale } = useT();
  const { money, date } = useBillingFormat();
  const slots = data.slots.filter((slot) => slot.feature === feature);
  const offer = data.offers.find((each) => each.feature === feature);
  const covered = data.covered[feature];
  const selling = data.open && data.paymentsOpen && offer && buyable(offer) ? offer : null;
  // With no plan there is nothing to add to: the plan card above already says to choose one.
  const reason =
    offer?.unavailable && offer.unavailable !== "no_subscription" ? offer.unavailable : null;

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">{t(`billing.lines.kind.${feature}`)}</h3>
            <p className="text-[13px] text-muted-foreground">
              {covered === null
                ? t("billing.lines.covered.unlimited")
                : t(`billing.lines.covered.${feature}`, { count: formatNumber(covered, locale) })}
            </p>
          </div>
          {isOwner && selling && (
            <BuyLineDialog
              accountId={accountId}
              offer={selling}
              simulated={data.simulated}
              startOpen={startOpen}
              onClosed={startOpen ? onBuyClosed : undefined}
            />
          )}
        </div>
        {selling && (
          <p className="text-[13px] text-muted-foreground">
            {t("billing.lines.price", { price: money(selling.monthlyPrice, selling.currency) })}
          </p>
        )}
        {reason && reason !== "unlimited" && (
          <p className="text-[13px] text-muted-foreground">
            {t(`billing.lines.unavailable.${reason}`)}
          </p>
        )}
        {slots.length > 0 && (
          <ul className="divide-y rounded-md border">
            {slots.map((slot) => (
              <li key={slot.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div>
                  <p className="font-medium">{slot.usedBy ?? t("billing.lines.free")}</p>
                  <p className="text-[13px] text-muted-foreground">
                    {t("billing.lines.slot", {
                      price: money(slot.monthlyPrice, slot.currency),
                      date: date(slot.paidUntil),
                    })}
                  </p>
                </div>
                <Badge variant={slot.renews ? "ok" : "outline"}>
                  {slot.renews ? t("billing.lines.renews") : t("billing.lines.stops")}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** The next renewal: one payment, line by line, and what the owner keeps. */
function Renewal({ page, isOwner }: { page: ReturnType<typeof useLines>; isOwner: boolean }) {
  const { t, locale } = useT();
  const { money, date } = useBillingFormat();
  const { sites } = page;
  const data = page.lines.data;
  const renewal = data?.renewal;
  if (!data || !renewal) return null;
  const on = date(renewal.renewsAt);
  const free = renewal.slots.workspaces;
  const freeSites = renewal.slots.websites;
  const freeRow = (feature: LineFeature, count: number, renewing: number) => (
    <li key={`free-${feature}`} className="flex flex-wrap items-center justify-between gap-3 p-3">
      <Label htmlFor={`renew-free-${feature}`} className="font-normal">
        {t(`billing.lines.renewal.free.${feature}`, { count: formatNumber(count, locale) })}
      </Label>
      <Switch
        id={`renew-free-${feature}`}
        checked={renewing > 0}
        disabled={!isOwner || page.freeSlots.isPending}
        onCheckedChange={(renew) => page.freeSlots.mutate({ feature, renew })}
      />
    </li>
  );

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div>
          <h3 className="font-semibold">{t("billing.lines.renewal.title", { date: on })}</h3>
          <p className="text-[13px] text-muted-foreground">
            {isOwner ? t("billing.lines.renewal.owner") : t("billing.lines.renewal.other")}
          </p>
        </div>
        <ul className="divide-y rounded-md border">
          {renewal.workspaces.map((workspace) => (
            <li key={workspace.id} className="space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Label htmlFor={`keep-${workspace.id}`} className="font-medium">
                    {workspace.name}
                  </Label>
                  <p className="text-[13px] text-muted-foreground">
                    {workspace.stays
                      ? t("billing.lines.renewal.stays")
                      : t("billing.lines.renewal.locks", { date: on })}
                  </p>
                </div>
                <Switch
                  id={`keep-${workspace.id}`}
                  checked={workspace.keep}
                  disabled={!isOwner}
                  onCheckedChange={(keep) =>
                    page.tick.mutate({
                      workspaceId: workspace.id,
                      keep,
                      keepWebsite: workspace.keepWebsite,
                    })
                  }
                />
              </div>
              {sites && (
                <div className="flex flex-wrap items-center justify-between gap-3 ps-4">
                  <Label htmlFor={`site-${workspace.id}`} className="font-normal">
                    {t("billing.lines.website.on")}
                  </Label>
                  <Switch
                    id={`site-${workspace.id}`}
                    size="sm"
                    checked={workspace.websiteOn}
                    disabled={!isOwner || page.website.isPending}
                    onCheckedChange={(next) =>
                      page.website.mutate({ workspaceId: workspace.id, on: next })
                    }
                  />
                </div>
              )}
              {sites && workspace.websiteOn && (
                <div className="flex flex-wrap items-center justify-between gap-3 ps-4">
                  <Label htmlFor={`keep-site-${workspace.id}`} className="font-normal">
                    {workspace.websiteStays
                      ? t("billing.lines.website.stays")
                      : t("billing.lines.website.off", { date: on })}
                  </Label>
                  <Switch
                    id={`keep-site-${workspace.id}`}
                    size="sm"
                    checked={workspace.keepWebsite}
                    disabled={!isOwner}
                    onCheckedChange={(keepWebsite) =>
                      page.tick.mutate({
                        workspaceId: workspace.id,
                        keep: workspace.keep,
                        keepWebsite,
                      })
                    }
                  />
                </div>
              )}
            </li>
          ))}
          {free.free > 0 && freeRow("workspaces", free.free, free.freeRenewing)}
          {sites &&
            freeSites.free > 0 &&
            freeRow("websites", freeSites.free, freeSites.freeRenewing)}
        </ul>
        <dl className="space-y-1">
          <div className="flex justify-between gap-3">
            <dt>{t("billing.lines.renewal.plan")}</dt>
            <dd className="tabular-nums">{money(renewal.planAmount, renewal.currency)}</dd>
          </div>
          {renewal.lines.map((line, index) => (
            <div key={index} className="flex justify-between gap-3">
              <dt>
                {line.feature ? t(`billing.lines.paid.${line.feature}`) : ""}
                <span className="text-muted-foreground">
                  {` · ${line.workspaceName ?? t("billing.lines.free")}`}
                </span>
              </dt>
              <dd className="tabular-nums">{money(line.amount, renewal.currency)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t pt-2 font-semibold">
            <dt>{t("billing.lines.renewal.total")}</dt>
            <dd className="tabular-nums">{money(renewal.total, renewal.currency)}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
