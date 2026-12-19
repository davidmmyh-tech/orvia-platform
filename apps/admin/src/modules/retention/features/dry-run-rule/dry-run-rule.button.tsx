import { errorText } from "@/lib/error-text";
import { Button } from "@orvistra/ui/ui/button";
import { runResult } from "../../shared/retention-format";
import type { RetentionRule } from "../../shared/retention-queries";
import { useDryRunRule } from "./use-dry-run-rule";

/** The dry-run button of one rule, with its answer under it: this one, or the last one asked. UI only (see useDryRunRule). */
export function DryRunRuleButton({ rule }: { rule: RetentionRule }) {
  const { run, running, result, error } = useDryRunRule(rule.id);
  const shown = result ?? rule.lastDryRun;

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button variant="outline" size="sm" loading={running} onClick={run} aria-label={`Dry run ${rule.id}`}>
        Dry run
      </Button>
      {shown && !running && (
        <span role="status" className="text-sm font-semibold">
          {runResult(shown)}
        </span>
      )}
      {error != null && !running && (
        <span role="alert" className="text-sm font-semibold text-error">
          {errorText(error)}
        </span>
      )}
    </div>
  );
}
