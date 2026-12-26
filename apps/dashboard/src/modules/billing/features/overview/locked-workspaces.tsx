import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { linesQuery, refreshBilling } from "../../shared/billing-queries";
import { unlockWorkspace } from "../../shared/billing.service";

/** The locked workspaces and unlocking one into a free place. Unlocking waits for the API. No markup. */
function useLocked(accountId: string) {
  const query = linesQuery(accountId);
  const lines = useQuery(query);
  const unlock = useMutation({
    mutationFn: (workspaceId: string) => unlockWorkspace(accountId, workspaceId),
    onSuccess: async (next) => {
      queryClient.setQueryData(query.queryKey, next);
      // The workspace is in use again: the menu, the usage and the limits follow.
      await refreshBilling(accountId);
    },
  });
  return { lines, unlock };
}

/** Workspaces beyond what the plan covers, each with its way back; nothing while none is locked. */
export function LockedWorkspaces({ accountId, isOwner }: { accountId: string; isOwner: boolean }) {
  const { t } = useT();
  const { lines, unlock } = useLocked(accountId);
  if (!lines.data || lines.data.locked.length === 0) return null;
  // With no plan there is nothing to unlock into: a plan brings the workspaces back (free-account.md).
  const noPlan = lines.data.offers.every((offer) => offer.unavailable === "no_subscription");
  return (
    <Card>
      <CardContent className="space-y-3">
        <h3 className="font-semibold">{t("billing.lines.locked.title")}</h3>
        <p className="text-[13px] text-muted-foreground">{t(noPlan ? "billing.lines.locked.noPlan" : isOwner ? "billing.lines.locked.owner" : "billing.lines.locked.other")}</p>
        {unlock.error != null && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{t(errorKeyOf(unlock.error))}</AlertDescription>
          </Alert>
        )}
        <ul className="divide-y rounded-md border">
          {lines.data.locked.map((workspace) => (
            <li key={workspace.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <span className="font-medium">{workspace.name}</span>
              {isOwner && !noPlan && (
                <Button variant="outline" size="sm" loading={unlock.isPending && unlock.variables === workspace.id} disabled={unlock.isPending} onClick={() => unlock.mutate(workspace.id)}>
                  {t("billing.lines.unlock")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
