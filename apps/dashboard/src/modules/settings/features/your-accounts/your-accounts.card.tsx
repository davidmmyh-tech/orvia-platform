import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/session";
import { useLeaveAccount } from "./use-leave-account";

type Account = Me["accounts"][number];

function LeaveDialog({ account, workspaces }: { account: Account; workspaces: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const leave = useLeaveAccount(account.id, () => setOpen(false));
  const onOpenChange = (next: boolean) => {
    if (!next && leave.isPending) return;
    if (next) leave.reset();
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={t("settings.accounts.leaveLabel", { workspaces })}
        >
          {t("settings.accounts.leave")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.accounts.leaveTitle")}</DialogTitle>
          <DialogDescription>
            {t("settings.accounts.leaveDescription", { workspaces })}
          </DialogDescription>
        </DialogHeader>
        {leave.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(leave.error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" loading={leave.isPending} onClick={() => leave.mutate()}>
            {t("settings.accounts.leave")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const roleBadge = { owner: "chip", admin: "info", member: "outline" } as const;

/**
 * Each account the user is in: their role, its workspaces, Open (its first workspace: how to move
 * to it from here), Manage (the owner and admins) and Leave (all but the owner).
 */
export function YourAccountsCard({ me }: { me: Me }) {
  const { t, locale } = useT();
  if (me.accounts.length === 0) return null;
  const join = (names: string[]) =>
    new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
  const day = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(iso));

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">{t("settings.accounts.title")}</h2>
        </CardTitle>
        <CardDescription>{t("settings.accounts.description")}</CardDescription>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        {me.accounts.map((account) => {
          const workspaces = join(account.workspaceNames);
          const deleting = account.deletionScheduledFor;
          const first = me.workspaces.find((w) => w.accountId === account.id);
          return (
            <div
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="space-y-1">
                <p className="font-medium">{workspaces}</p>
                {account.ownerName && (
                  <p className="text-sm text-muted-foreground">
                    {t("settings.accounts.sharedBy", { name: account.ownerName })}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Badge variant={roleBadge[account.role]}>
                    {t(`settings.accounts.${account.role}`)}
                  </Badge>
                  {deleting && (
                    <Badge variant="bad">
                      {t("settings.accounts.deleting", { date: day(deleting) })}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <div className="flex flex-wrap justify-end gap-2">
                  {first && (
                    <Button asChild size="sm">
                      <Link
                        to="/w/$workspaceId"
                        params={{ workspaceId: first.id }}
                        aria-label={t("settings.accounts.openLabel", { workspace: first.name })}
                      >
                        {t("settings.accounts.open")}
                      </Link>
                    </Button>
                  )}
                  {account.role === "owner" && deleting && (
                    <Button asChild variant="outline" size="sm">
                      <Link to="/accounts/$accountId/deletion" params={{ accountId: account.id }}>
                        {t("settings.accounts.reviewDeletion")}
                      </Link>
                    </Button>
                  )}
                  {account.role !== "member" && !deleting && (
                    <Button asChild variant="outline" size="sm">
                      <Link to="/accounts/$accountId/members" params={{ accountId: account.id }}>
                        {t("settings.accounts.manage")}
                      </Link>
                    </Button>
                  )}
                  {account.role === "owner" && !deleting && (
                    <Button asChild variant="ghost" size="sm">
                      <Link to="/accounts/$accountId/settings" params={{ accountId: account.id }}>
                        {t("settings.accounts.settings")}
                      </Link>
                    </Button>
                  )}
                  {account.role !== "owner" && (
                    <LeaveDialog account={account} workspaces={workspaces} />
                  )}
                </div>
                {account.role === "owner" && (
                  <p className="text-[13px] text-muted-foreground">
                    {t("settings.accounts.ownerNote")}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
