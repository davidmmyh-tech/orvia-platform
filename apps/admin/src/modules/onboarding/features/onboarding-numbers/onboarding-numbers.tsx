import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Loader } from "@orvistra/ui/app/loader";
import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/error-text";
import { STEP_LABELS } from "../../shared/onboarding-labels";
import { onboardingSummaryQuery } from "../../shared/onboarding.service";

const n = (value: number) => value.toLocaleString("en");

/**
 * Onboarding in numbers, for staff (onboarding.md): accounts held to it and the step each waits
 * at, finished in the last week, and how long it takes. A stuck owner is helped from their account.
 */
export function OnboardingNumbers() {
  const summary = useQuery(onboardingSummaryQuery);
  const data = summary.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">Onboarding</h2>
        </CardTitle>
        <CardDescription>
          A new account sets up its first workspace before it is used. {data && !data.flagOn && "The flag onboarding is off: nobody is held now."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {summary.isError && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              {errorText(summary.error)}
              <Button variant="outline" size="sm" onClick={() => summary.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {summary.isPending && <div className="flex h-24 items-center justify-center"><Loader /></div>}
        {data && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Onboarding now" value={n(data.onboarding)} />
            <StatCard label="Finished, 7 days" value={n(data.finishedLast7Days)} />
            <StatCard label="Median time, 30 days" value={data.medianMinutes === null ? "None yet" : `${n(data.medianMinutes)} min`} />
            <StatCard
              label="Waiting at"
              value={
                data.onboarding === 0
                  ? "Nobody"
                  : (Object.entries(data.atStep) as [keyof typeof STEP_LABELS, number][])
                      .filter(([, count]) => count > 0)
                      .map(([step, count]) => `${STEP_LABELS[step]} ${n(count)}`)
                      .join(", ")
              }
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
