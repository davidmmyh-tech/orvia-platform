import { errorKeyOf } from "@orvistra/api-client/form";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Progress } from "@orvistra/ui/ui/progress";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { ImportCheck, Spec } from "../../shared/catalog.service";
import { Part } from "../../shared/parts";
import { Problems } from "./check-step";
import type { Import, Run } from "./use-import";

/** The import as it goes: how far it is, which products are being added, how long is left; then what came of it. UI only. */
export function RunStep({ flow, run, plan, specs, seeProducts }: { flow: Import; run: Run; plan: ImportCheck; specs: readonly Spec[]; seeProducts: (label: string) => ReactNode }) {
  const { t, locale } = useT();
  const number = new Intl.NumberFormat(locale);
  const passed = run.added + run.leftOut;
  const busy = run.state === "running" || run.state === "stopping";

  const nowText = () => {
    if (run.state === "stopping") return t("catalog.import.run.stopping");
    if (!run.now) return null;
    const name = localText(run.now.first, locale);
    return run.now.more > 0 ? t("catalog.import.run.nowMore", { name, count: run.now.more }) : t("catalog.import.run.now", { name });
  };
  const leftText = () => {
    if (run.secondsLeft === null) return t("catalog.import.run.timing");
    // Rounded up to five seconds: a number that jumps each moment says less.
    return run.secondsLeft < 60 ? t("catalog.import.run.seconds", { count: number.format(Math.max(5, Math.ceil(run.secondsLeft / 5) * 5)) }) : t("catalog.import.run.minutes", { count: number.format(Math.ceil(run.secondsLeft / 60)) });
  };

  const results = (
    <div className="grid gap-3 sm:grid-cols-2">
      <StatCard label={t("catalog.import.done.added")} value={number.format(run.added)} />
      <StatCard label={t("catalog.import.check.leftOut")} value={number.format(plan.leftOut + run.leftOut)} />
    </div>
  );

  return (
    <div className="space-y-6">
      {run.state === "done" ? (
        <Part id="import-run" title={t("catalog.import.done.title")} intro={t(flow.publish ? "catalog.import.done.nextPublished" : "catalog.import.done.next")}>
          {results}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {seeProducts(t("catalog.import.done.see"))}
            <Button variant="outline" onClick={flow.again}>
              {t("catalog.import.done.again")}
            </Button>
          </div>
        </Part>
      ) : (
        <Part id="import-run" title={t("catalog.import.run.title")} intro={busy ? t("catalog.import.run.stay") : undefined}>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3 tabular-nums">
              <span className="font-semibold">{t("catalog.import.run.progress", { done: number.format(passed), total: number.format(plan.products) })}</span>
              <span className="text-sm text-muted-foreground">{number.format(Math.floor((passed / plan.products) * 100))}%</span>
            </div>
            <Progress aria-label={t("catalog.import.run.title")} value={(passed / plan.products) * 100} />
            {busy && (
              <div className="flex min-h-6 flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted-foreground">
                <bdi className="min-w-0 truncate">{nowText()}</bdi>
                <span className="tabular-nums">{leftText()}</span>
              </div>
            )}
          </div>
          {results}
          {run.state === "stopped" && (
            <Alert>
              <AlertDescription>{t("catalog.import.run.stopped")}</AlertDescription>
            </Alert>
          )}
          {run.state === "failed" && (
            <Alert variant="destructive">
              <AlertDescription>
                {t("catalog.import.run.failed")} {t(errorKeyOf(run.error))}
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {busy ? (
              <Button variant="outline" disabled={run.state === "stopping"} onClick={flow.stop}>
                {t("catalog.import.run.stop")}
              </Button>
            ) : (
              <>
                {seeProducts(t("catalog.import.done.see"))}
                <Button onClick={flow.goOn}>{t("catalog.import.run.goOn")}</Button>
              </>
            )}
          </div>
        </Part>
      )}
      <Problems problems={run.state === "done" ? [...plan.problems, ...run.problems] : run.problems} total={(run.state === "done" ? plan.problemCount : 0) + run.problems.length} specs={specs} />
    </div>
  );
}
