import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { cn } from "@orvistra/ui/lib/utils";
import { Check, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { Onboarding, OnboardingStep } from "../../shared/onboarding.service";
import { MeetTeam } from "./meet-team";
import { type Shown, stepAfter, stepBefore } from "./onboarding.schema";
import { useOnboarding } from "./use-onboarding";

/**
 * A new account's onboarding (docs/features/onboarding.md): the steps in order, each the feature's
 * own screen (handed in by the route), and Finish once the API says every step is done.
 */
export function OnboardingPage({
  accountId,
  workspaceId,
  workspaceName,
  onboarding,
  shown,
  onGo,
  onFinished,
  steps,
}: {
  accountId: string;
  workspaceId: string;
  workspaceName: string;
  onboarding: Onboarding;
  shown: Shown;
  onGo: (step: Shown) => void;
  onFinished: () => void;
  /** The screens of the brief, brand and store steps. */
  steps: Record<Exclude<OnboardingStep, "team">, ReactNode>;
}) {
  const { t } = useT();
  const { intro, finish } = useOnboarding(accountId, workspaceId);
  const keys = onboarding.steps.map((step) => step.key);
  const firstOpen = onboarding.steps.findIndex((step) => !step.done);
  const reachable = (i: number) => firstOpen === -1 || i <= firstOpen;
  const current = shown === "done" ? null : onboarding.steps.find((step) => step.key === shown)!;
  const before = stepBefore(onboarding, shown);
  const error = intro.error ?? finish.error;

  const next = () => {
    if (shown === "team" && !current!.done) intro.mutate(undefined, { onSuccess: () => onGo(stepAfter(onboarding, "team")) });
    else if (shown !== "done") onGo(stepAfter(onboarding, shown));
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <nav aria-label={t("onboarding.steps.label")} className="space-y-2">
        <p className="text-[13px] font-semibold text-muted-foreground tabular-nums">
          {shown === "done" ? t("onboarding.step.done") : t("onboarding.progress", { at: keys.indexOf(shown) + 1, of: keys.length })}
        </p>
        <ol className="flex flex-wrap gap-2">
          {onboarding.steps.map((step, i) => (
            <li key={step.key}>
              <Button
                variant={step.key === shown ? "default" : "outline"}
                size="sm"
                disabled={!reachable(i)}
                aria-current={step.key === shown ? "step" : undefined}
                aria-label={!reachable(i) ? `${t(`onboarding.step.${step.key}`)}: ${t("onboarding.step.locked")}` : undefined}
                onClick={() => onGo(step.key)}
              >
                {step.done ? <Check aria-hidden /> : !reachable(i) ? <Lock aria-hidden /> : <span aria-hidden className="tabular-nums">{i + 1}</span>}
                {t(`onboarding.step.${step.key}`)}
                {step.done && <span className="sr-only">{` (${t("onboarding.step.done")})`}</span>}
              </Button>
            </li>
          ))}
        </ol>
      </nav>

      <div>
        {shown === "team" && <MeetTeam workspaceName={workspaceName} />}
        {shown !== "team" && shown !== "done" && steps[shown]}
        {shown === "done" && (
          <header className="space-y-2 py-6">
            <h1 className="font-display text-2xl font-semibold">{t("onboarding.ready.title")}</h1>
            <p className="max-w-prose text-muted-foreground">{t("onboarding.ready.body")}</p>
          </header>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
        </Alert>
      )}

      <footer className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-background py-4">
        <Button variant="outline" className={cn(!before && "invisible")} onClick={() => before && onGo(before)}>
          {t("onboarding.back")}
        </Button>
        <p className={cn("ms-auto text-[13px] text-muted-foreground", (!current || current.done || current.key === "team") && "invisible")} role="status">
          {current && current.key !== "team" ? t(`onboarding.left.${current.key}`) : ""}
        </p>
        {shown === "done" ? (
          <Button loading={finish.isPending} onClick={() => finish.mutate(undefined, { onSuccess: onFinished })}>
            {t("onboarding.finish")}
          </Button>
        ) : (
          <Button disabled={shown !== "team" && !current!.done} loading={intro.isPending} onClick={next}>
            {t(shown === "team" ? "onboarding.continue" : "onboarding.next")}
          </Button>
        )}
      </footer>
    </div>
  );
}
