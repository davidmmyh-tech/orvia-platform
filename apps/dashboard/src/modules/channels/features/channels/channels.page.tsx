import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Link2, RefreshCw, Unplug } from "lucide-react";
import { useState } from "react";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { type Channel, CHANNELS, type SocialAccount } from "../../shared/channels.service";
import { ChooseOptionDialog } from "./choose-option.dialog";
import { isKnownAudience } from "./tiktok-choices.schema";
import { StoreLinksCard } from "./store-links.card";
import { TiktokChoicesDialog } from "./tiktok-choices.dialog";
import { useChannels, useConnection } from "./use-channels";

/**
 * A workspace's channels (social-publishing.md, Routes): one row per channel with the account
 * connected to it, or a way to connect one. Members see; the owner and admins (`canManage`)
 * connect, choose and disconnect. `returning` is the channel whose sign-in the person just came
 * back from. UI only; see useChannels and useConnection.
 */
export function ChannelsPage({ workspaceId, canManage, returning, onSettled }: { workspaceId: string; canManage: boolean; returning: Channel | null; onSettled: () => void }) {
  const { t } = useT();
  const { accounts, connect, connecting, connectError, disconnect, disconnectError } = useChannels(workspaceId);
  const { connection, choose, chooseError } = useConnection(workspaceId, canManage ? returning : null);
  const [removing, setRemoving] = useState<Channel | null>(null);
  const [tiktokOpen, setTiktokOpen] = useState(false);
  const sitesOpen = useFlag("sites");

  const header = (
    <header className="space-y-1">
      <h1 className="text-2xl font-semibold">{t("channels.title")}</h1>
      <p className="max-w-xl text-muted-foreground">{t("channels.intro")}</p>
    </header>
  );
  if (accounts.isPending) return <PageLoader />;
  if (accounts.isError) {
    return (
      <div className="space-y-5">
        {header}
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t("channels.loadFailed")}
            <Button variant="outline" size="sm" onClick={() => void accounts.refetch()}>
              {t("channels.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const { open } = accounts.data;
  const accountOf = (channel: Channel): SocialAccount | undefined => accounts.data.accounts.find((account) => account.channel === channel);
  const tiktok = accountOf("tiktok");
  const name = (channel: Channel) => t(`brief.channel.${channel}`);
  const closeRemoving = () => {
    if (disconnect.isPending) return;
    disconnect.reset();
    setRemoving(null);
  };

  /** What became of the sign-in the person came back from. */
  const outcome = () => {
    if (!returning || !canManage) return null;
    const channel = name(returning);
    if (connection.isPending) return <Alert><AlertDescription>{t("channels.return.checking", { channel })}</AlertDescription></Alert>;
    const state = connection.isError ? "failed" : connection.data.state;
    if (state === "none" || state === "awaiting_choice") return null;
    if (state === "connected") {
      return (
        <Alert variant="success">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t("channels.return.connected", { channel })}
            <Button variant="outline" size="sm" onClick={onSettled}>
              {t("channels.return.ok")}
            </Button>
          </AlertDescription>
        </Alert>
      );
    }
    return (
      <Alert variant={state === "awaiting_sign_in" ? "warning" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t(`channels.return.${state}`, { channel })}
          {state === "awaiting_sign_in" ? (
            <Button variant="outline" size="sm" loading={connection.isFetching} onClick={() => void connection.refetch()}>
              <RefreshCw aria-hidden />
              {t("channels.return.check")}
            </Button>
          ) : (
            <Button variant="outline" size="sm" loading={connecting === returning} onClick={() => connect(returning)}>
              {t("channels.return.again")}
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  };

  return (
    <div className="space-y-5">
      {header}
      {!open && (
        <Alert>
          <AlertDescription>{t("channels.closed")}</AlertDescription>
        </Alert>
      )}
      {!canManage && (
        <Alert>
          <AlertDescription>{t("channels.viewOnly")}</AlertDescription>
        </Alert>
      )}
      {outcome()}
      {connectError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`error.${connectError}` as never)}</AlertDescription>
        </Alert>
      )}

      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {CHANNELS.map((channel) => {
          const account = accountOf(channel);
          const needsChoices = channel === "tiktok" && account !== undefined && account.tiktok === null;
          return (
            <li key={channel} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{name(channel)}</h2>
                  {!account && <Badge variant="off">{t("channels.state.none")}</Badge>}
                  {account?.state === "connected" && <Badge variant={needsChoices ? "warn" : "ok"}>{t(needsChoices ? "channels.state.choices" : "channels.state.connected")}</Badge>}
                  {account?.state === "reconnect_needed" && <Badge variant="bad">{t("channels.state.reconnect")}</Badge>}
                </div>
                {account ? (
                  <p className="truncate text-sm text-muted-foreground">
                    <bdi>{account.name ?? account.handle ?? name(channel)}</bdi>
                    {account.name && account.handle && (
                      <>
                        {" · "}
                        <bdi dir="ltr">@{account.handle}</bdi>
                      </>
                    )}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">{t(`channels.needs.${channel}`)}</p>
                )}
                {account?.state === "reconnect_needed" && <p className="text-[13px] text-error">{t("channels.reconnect.why")}</p>}
                {needsChoices && <p className="text-[13px] text-muted-foreground">{t("channels.tiktok.needed")}</p>}
                {channel === "tiktok" && account?.tiktok && (
                  <p className="text-[13px] text-muted-foreground">
                    {t("channels.tiktok.chosen", {
                      audience: isKnownAudience(account.tiktok.audience) ? t(`channels.tiktok.audience.${account.tiktok.audience}`) : account.tiktok.audience,
                      comments: t(account.tiktok.allowComments ? "channels.tiktok.comments.on" : "channels.tiktok.comments.off"),
                    })}
                  </p>
                )}
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  {channel === "tiktok" && account && open && (
                    <Button variant={needsChoices ? "default" : "outline"} size="sm" onClick={() => setTiktokOpen(true)}>
                      {t(needsChoices ? "channels.tiktok.open" : "channels.tiktok.change")}
                    </Button>
                  )}
                  {open && (!account || account.state === "reconnect_needed") && (
                    <Button variant={account ? "default" : "outline"} size="sm" loading={connecting === channel} disabled={connecting !== null && connecting !== channel} aria-label={t(account ? "channels.reconnect.named" : "channels.connect.named", { channel: name(channel) })} onClick={() => connect(channel)}>
                      <Link2 aria-hidden />
                      {t(account ? "channels.reconnect" : "channels.connect")}
                    </Button>
                  )}
                  {account && (
                    <Button variant="outline" size="sm" aria-label={t("channels.disconnect.named", { channel: name(channel) })} onClick={() => setRemoving(channel)}>
                      <Unplug aria-hidden />
                      {t("channels.disconnect")}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {sitesOpen && <StoreLinksCard workspaceId={workspaceId} />}
      <p className="max-w-xl text-[13px] text-muted-foreground">{t("channels.note")}</p>

      {returning && canManage && connection.data?.state === "awaiting_choice" && (
        <ChooseOptionDialog channel={returning} options={connection.data.options} choosing={choose.isPending ? choose.variables : null} error={chooseError} onChoose={(optionId) => choose.mutate(optionId)} onClose={onSettled} />
      )}
      {tiktokOpen && tiktok && <TiktokChoicesDialog workspaceId={workspaceId} account={tiktok} onClose={() => setTiktokOpen(false)} />}

      <Dialog open={removing !== null} onOpenChange={(isOpen) => !isOpen && closeRemoving()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{removing && t("channels.disconnect.title", { channel: name(removing) })}</DialogTitle>
            <DialogDescription>{t("channels.disconnect.body")}</DialogDescription>
          </DialogHeader>
          {disconnectError && (
            <Alert variant="destructive">
              <AlertDescription>{t(`error.${disconnectError}` as never)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={disconnect.isPending} onClick={closeRemoving}>
              {t("channels.cancel")}
            </Button>
            <Button variant="destructive" loading={disconnect.isPending} onClick={() => removing && disconnect.mutate(removing, { onSuccess: () => setRemoving(null) })}>
              {t("channels.disconnect.yes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
