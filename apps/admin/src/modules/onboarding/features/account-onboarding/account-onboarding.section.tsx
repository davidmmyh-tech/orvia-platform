import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Loader } from "@orvistra/ui/app/loader";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { STEP_LABELS } from "../../shared/onboarding-labels";
import { accountOnboardingQuery, onboardingSummaryQuery, skipOnboarding } from "../../shared/onboarding.service";

const when = (date: string | null) => (date ? new Date(date).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" }) : "");

/**
 * An account's onboarding on its admin page (onboarding.md): where its owner is, and skipping it
 * when they are stuck. Skipping is audited and cannot be undone.
 */
export function AccountOnboardingSection({ accountId }: { accountId: string }) {
  const queryClient = useQueryClient();
  const state = useQuery(accountOnboardingQuery(accountId));
  const skip = useMutation({
    mutationFn: () => skipOnboarding(accountId),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: accountOnboardingQuery(accountId).queryKey });
      await queryClient.invalidateQueries({ queryKey: onboardingSummaryQuery.queryKey });
    },
  });
  const data = state.data;

  return (
    <section aria-labelledby="account-onboarding" className="space-y-4">
      <h2 id="account-onboarding" className="text-lg font-semibold">
        Onboarding
      </h2>
      {state.isPending && <div className="flex h-16 items-center justify-center"><Loader /></div>}
      {state.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {errorText(state.error)}
            <Button variant="outline" size="sm" onClick={() => state.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {data?.state === "not_required" && <p className="text-muted-foreground">Not required: the account was opened before onboarding, or its first workspace is gone.</p>}
      {data?.state === "finished" && (
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant="ok">Finished</Badge>
          <span className="text-muted-foreground">{when(data.onboardedAt)}</span>
        </p>
      )}
      {data?.state === "onboarding" && data.onboarding && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-4">
          <div className="space-y-1">
            <p className="flex flex-wrap items-center gap-2">
              <Badge variant="info">Onboarding</Badge>
              <span>Waiting at: {STEP_LABELS[data.onboarding.next ?? "finish"]}</span>
            </p>
            <p className="text-[13px] text-muted-foreground">
              Started {when(data.startedAt)}. Done: {data.onboarding.steps.filter((s) => s.done).map((s) => STEP_LABELS[s.key]).join(", ") || "nothing yet"}.
            </p>
          </div>
          <Button variant="outline" loading={skip.isPending} onClick={() => skip.mutate()}>
            Skip onboarding
          </Button>
        </div>
      )}
      {skip.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(skip.error)}</AlertDescription>
        </Alert>
      )}
    </section>
  );
}
