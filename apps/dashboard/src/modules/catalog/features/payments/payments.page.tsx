import { ApiError } from "@orvistra/api-client";
import { FormError, PasswordField, TextField } from "@orvistra/ui/app/form-field";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import type { ConnectedGateway, OfferedGateway, PaymentSettings } from "../../shared/catalog.service";
import { LoadFailed } from "../../shared/load-failed";
import { ChangeError, Fact, Part } from "../../shared/parts";
import { useConnectForm, usePayments } from "./use-payments";

/** A gateway's and a key's words, by the names the API answers; a name the app does not know yet reads as a general word. */
const GATEWAY_TEXT = { simulated: "catalog.payments.gateway.simulated" } as const;
const KEY_TEXT = { publicKey: "catalog.payments.key.publicKey", secretKey: "catalog.payments.key.secretKey" } as const;
const gatewayKey = (name: string) => GATEWAY_TEXT[name as keyof typeof GATEWAY_TEXT] ?? "catalog.payments.gateway.other";
const keyKey = (name: string) => KEY_TEXT[name as keyof typeof KEY_TEXT] ?? "catalog.payments.key.other";

/**
 * The store's own payment account, so shoppers can pay online (commerce/online-payment.md). The
 * account's owner and admins connect it; a member is told who can. Cash always stays. UI only; see usePayments.
 */
export function PaymentsPage({ workspaceId, back, websiteLink }: { workspaceId: string; back: (label: string) => ReactNode; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const { payments, disconnect } = usePayments(workspaceId);

  const head = (
    <>
      <div>{back(t("catalog.product.back"))}</div>
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("catalog.payments.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("catalog.payments.intro")}</p>
      </header>
    </>
  );
  if (payments.isPending) return <PageLoader label={t("catalog.payments.loading")} />;
  if (payments.isError)
    return (
      <div className="max-w-3xl space-y-6">
        {head}
        {payments.error instanceof ApiError && payments.error.status === 403 && payments.error.errorCode === "forbidden" ? (
          <Alert>
            <AlertDescription>{t("catalog.payments.refused")}</AlertDescription>
          </Alert>
        ) : (
          <LoadFailed error={payments.error} what={t("catalog.payments.loadFailed")} retry={() => void payments.refetch()} websiteLink={websiteLink} />
        )}
      </div>
    );
  const settings = payments.data;

  return (
    <div className="max-w-3xl space-y-6">
      {head}
      {!settings.open && (
        <Alert>
          <AlertDescription>{t(settings.connected ? "catalog.payments.closedConnected" : "catalog.payments.closed")}</AlertDescription>
        </Alert>
      )}
      {settings.connected ? <ConnectedCard workspaceId={workspaceId} settings={settings} connected={settings.connected} disconnect={disconnect} /> : settings.open && <ConnectCard workspaceId={workspaceId} gateways={settings.gateways} />}
    </div>
  );
}

function GatewayName({ name, simulated }: { name: string; simulated: boolean }) {
  const { t } = useT();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {t(gatewayKey(name))}
      {simulated && <Badge variant="info">{t("catalog.payments.test")}</Badge>}
    </span>
  );
}

/** The account connected: what can be shown of it, whether it works, and changing or removing it. */
function ConnectedCard({ workspaceId, settings, connected, disconnect }: { workspaceId: string; settings: PaymentSettings; connected: ConnectedGateway; disconnect: ReturnType<typeof usePayments>["disconnect"] }) {
  const { t, locale } = useT();
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  // Keys can be changed only for a gateway still offered, while connecting is open.
  const offered = settings.open ? settings.gateways.find((gateway) => gateway.name === connected.gateway) : undefined;
  const stopped = connected.state === "stopped";
  return (
    <Part
      id="payments-connected"
      title={t("catalog.payments.connected")}
      action={
        !editing && (
          <div className="flex flex-wrap gap-2">
            {offered && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                {t("catalog.payments.changeKeys")}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setAsking(true)}>
              {t("catalog.payments.disconnect")}
            </Button>
          </div>
        )
      }
    >
      {stopped && (
        <Alert variant="warning">
          <AlertDescription>{t("catalog.payments.stopped", { date: date.format(new Date(connected.stoppedAt ?? connected.checkedAt)) })}</AlertDescription>
        </Alert>
      )}
      {editing && offered ? (
        <ConnectForm workspaceId={workspaceId} gateway={offered} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
      ) : (
        <dl className="divide-y divide-border">
          <Fact label={t("catalog.payments.connect.gateway")}>
            <GatewayName name={connected.gateway} simulated={connected.simulated} />
          </Fact>
          <Fact label={t("catalog.payments.state")}>
            <Badge variant={stopped ? "bad" : "ok"}>{t(stopped ? "catalog.payments.state.stopped" : "catalog.payments.state.working")}</Badge>
          </Fact>
          {Object.entries(connected.shown).map(([name, value]) => (
            <Fact key={name} label={t(keyKey(name))}>
              <span dir="ltr">{value}</span>
            </Fact>
          ))}
          <Fact label={t("catalog.payments.connectedAt")}>{date.format(new Date(connected.connectedAt))}</Fact>
          <Fact label={t("catalog.payments.checkedAt")}>{date.format(new Date(connected.checkedAt))}</Fact>
        </dl>
      )}
      {connected.simulated && !editing && <p className="text-sm text-muted-foreground">{t("catalog.payments.test.note")}</p>}

      <Dialog open={asking} onOpenChange={(open) => !open && !disconnect.isPending && setAsking(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("catalog.payments.disconnect.title", { gateway: t(gatewayKey(connected.gateway)) })}</DialogTitle>
            <DialogDescription>{t("catalog.payments.disconnect.text")}</DialogDescription>
          </DialogHeader>
          <ChangeError error={disconnect.error} />
          <DialogFooter>
            <Button variant="outline" disabled={disconnect.isPending} onClick={() => setAsking(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" loading={disconnect.isPending} onClick={() => disconnect.mutate(undefined, { onSuccess: () => setAsking(false) })}>
              {t("catalog.payments.disconnect")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Part>
  );
}

/** No account yet: the gateway, chosen where more than one is offered, and its keys. */
function ConnectCard({ workspaceId, gateways }: { workspaceId: string; gateways: readonly OfferedGateway[] }) {
  const { t } = useT();
  const [name, setName] = useState(gateways[0]?.name ?? "");
  const gateway = gateways.find((item) => item.name === name);
  return (
    <Part id="payments-connect" title={t("catalog.payments.connect.title")} intro={t("catalog.payments.connect.intro")}>
      {gateways.length > 1 && (
        <div className="space-y-1.5">
          <Label htmlFor="payments-gateway">{t("catalog.payments.connect.gateway")}</Label>
          <Select value={name} onValueChange={setName}>
            <SelectTrigger id="payments-gateway" className="w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {gateways.map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  {t(gatewayKey(item.name))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {gateway && (
        <>
          {gateways.length === 1 && (
            <p>
              <GatewayName name={gateway.name} simulated={gateway.simulated} />
            </p>
          )}
          {gateway.simulated && <p className="text-sm text-muted-foreground">{t("catalog.payments.test.note")}</p>}
          {/* A new form for each gateway: its keys are its own. */}
          <ConnectForm key={gateway.name} workspaceId={workspaceId} gateway={gateway} onDone={() => undefined} />
        </>
      )}
    </Part>
  );
}

function ConnectForm({ workspaceId, gateway, onDone, onCancel }: { workspaceId: string; gateway: OfferedGateway; onDone: () => void; onCancel?: () => void }) {
  const { t } = useT();
  const { form, submit, pending } = useConnectForm(workspaceId, gateway, onDone);
  const { errors } = form.formState;
  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      {gateway.keyFields.map((field) =>
        field.secret ? (
          <PasswordField key={field.name} id={`payments-key-${field.name}`} label={t(keyKey(field.name))} hint={t("catalog.payments.key.secretHint")} autoComplete="off" className="max-w-md" error={errors[field.name]} {...form.register(field.name)} />
        ) : (
          <TextField key={field.name} id={`payments-key-${field.name}`} label={t(keyKey(field.name))} dir="ltr" autoComplete="off" className="max-w-md" error={errors[field.name]} {...form.register(field.name)} />
        ),
      )}
      <FormError error={errors.root} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {t("catalog.payments.connect")}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}
