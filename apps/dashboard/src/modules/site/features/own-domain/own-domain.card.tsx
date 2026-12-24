import { errorKeyOf } from "@orvistra/api-client/form";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Input } from "@orvistra/ui/ui/input";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { ConnectedDomain, OwnDomain } from "../../shared/own-domain.service";
import { DomainRecords } from "./domain-records";
import { isWaiting, standingOf, STATUS_TONE } from "./own-domain.schema";
import { RemoveDomainDialog } from "./remove-domain.dialog";
import { useCheckDomain, useConnectDomain, useOwnDomain } from "./use-own-domain";

type PlansLink = (label: string) => ReactNode;

/**
 * The store at its merchant's own domain (sites/own-domains.md): connecting one, the records to
 * add and where it stands. `canEdit`: the owner and admins. `plansLink`: the way to a plan that
 * includes it, for the owner. UI only; see use-own-domain.
 */
export function OwnDomainCard({
  workspaceId,
  canEdit,
  plansLink,
}: {
  workspaceId: string;
  canEdit: boolean;
  plansLink?: PlansLink;
}) {
  const { t } = useT();
  const own = useOwnDomain(workspaceId);
  return (
    <section aria-labelledby="own-domain-title">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="own-domain-title" className="text-lg font-semibold">
              {t("domain.title")}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="min-h-32 space-y-4">
          {own.data ? (
            own.data.domain ? (
              <Connected
                workspaceId={workspaceId}
                domain={own.data.domain}
                waitDays={own.data.waitDays}
                canEdit={canEdit}
              />
            ) : (
              <NotConnected
                workspaceId={workspaceId}
                own={own.data}
                canEdit={canEdit}
                plansLink={plansLink}
              />
            )
          ) : own.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {t("domain.loadFailed")} {t(errorKeyOf(own.error))}
                </span>
                <Button variant="outline" size="sm" onClick={() => void own.refetch()}>
                  {t("common.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <Loader />
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function NotConnected({
  workspaceId,
  own,
  canEdit,
  plansLink,
}: {
  workspaceId: string;
  own: OwnDomain;
  canEdit: boolean;
  plansLink?: PlansLink;
}) {
  const { t } = useT();
  return (
    <>
      <p>{t("domain.intro")}</p>
      {!own.open ? (
        <p className="text-sm text-muted-foreground">{t("domain.closed")}</p>
      ) : !own.included ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {t(plansLink ? "domain.notInPlan.owner" : "domain.notInPlan")}
          </p>
          {plansLink?.(t("domain.plans"))}
        </div>
      ) : canEdit ? (
        <ConnectForm workspaceId={workspaceId} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("domain.member.none")}</p>
      )}
    </>
  );
}

function ConnectForm({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const { form, submit, pending } = useConnectDomain(workspaceId);
  const { errors } = form.formState;
  const hint = t("domain.field.hint");
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <Field id="own-domain" label={t("domain.field")} hint={hint} error={errors.hostname}>
        <Input
          {...fieldAria("own-domain", { hint, error: errors.hostname })}
          dir="ltr"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="www.yourbrand.com"
          {...form.register("hostname")}
        />
      </Field>
      <FormError error={errors.root} />
      <Button type="submit" loading={pending}>
        {t("domain.connect")}
      </Button>
    </form>
  );
}

function Connected({
  workspaceId,
  domain,
  waitDays,
  canEdit,
}: {
  workspaceId: string;
  domain: ConnectedDomain;
  waitDays: number;
  canEdit: boolean;
}) {
  const { t, locale } = useT();
  const check = useCheckDomain(workspaceId);
  const standing = standingOf(domain);
  // Nothing the person adds would help: another store has it, or it cannot be connected at all.
  const hopeless = standing === "taken" || standing === "refused";
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
      new Date(iso),
    );
  const address = <bdi dir="ltr">{domain.hostname}</bdi>;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-semibold break-all">
          {standing === "live" ? (
            <a
              href={`https://${domain.hostname}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              {address}
            </a>
          ) : (
            address
          )}
        </p>
        <Badge variant={STATUS_TONE[domain.status]}>{t(`domain.status.${domain.status}`)}</Badge>
      </div>
      <p>{t(`domain.says.${standing}`, { days: waitDays })}</p>
      {domain.status !== "live" && !hopeless && <DomainRecords records={domain.records} />}
      {domain.forwardFrom && !hopeless && (
        <div className="space-y-1 rounded-lg border border-border p-4 text-sm">
          <h3 className="font-semibold">
            {t("domain.forward.title", { domain: domain.forwardFrom })}
          </h3>
          <p className="text-muted-foreground">
            {t("domain.forward.body", { domain: domain.forwardFrom, host: domain.hostname })}
          </p>
        </div>
      )}
      {domain.checkedAt && (
        <p className="text-sm text-muted-foreground tabular-nums">
          {t("domain.checked", { date: time(domain.checkedAt) })}{" "}
          {isWaiting(domain) &&
            domain.waitsUntil &&
            t("domain.until", { date: time(domain.waitsUntil) })}
        </p>
      )}
      {check.error != null && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(check.error))}</AlertDescription>
        </Alert>
      )}
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          {domain.status !== "live" && standing !== "refused" && (
            <Button variant="outline" loading={check.isPending} onClick={() => check.mutate()}>
              {t("domain.check")}
            </Button>
          )}
          <RemoveDomainDialog workspaceId={workspaceId} hostname={domain.hostname} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("domain.member.only")}</p>
      )}
    </>
  );
}
