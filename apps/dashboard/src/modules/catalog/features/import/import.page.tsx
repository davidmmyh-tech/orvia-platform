import { FileDropzone } from "@orvistra/ui/app/file-dropzone";
import { Loader, PageLoader } from "@orvistra/ui/app/loader";
import { StepsBar } from "@orvistra/ui/app/steps-bar";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { LoadFailed } from "../../shared/load-failed";
import { Part } from "../../shared/parts";
import { CheckStep } from "./check-step";
import { MatchStep } from "./match-step";
import { FILE_TYPES, FileError, MAX_FILE_BYTES } from "./read-table";
import { RunStep } from "./run-step";
import { type Import, type Step, useImport } from "./use-import";

const STEPS: readonly Step[] = ["file", "match", "check", "run"];

/**
 * Products from a merchant's own file (commerce/catalog.md, Importing products): the file, which
 * column is what, what would be added, then the import as it goes. Everyone in the workspace may.
 * The links come from the route. UI only; see useImport.
 */
export function ImportPage({ workspaceId, back, websiteLink }: { workspaceId: string; back: (label: string) => ReactNode; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const flow = useImport(workspaceId);
  const { catalog, specs, step } = flow;

  if (catalog.isError || specs.isError) {
    const failed = catalog.isError ? catalog : specs;
    return <LoadFailed error={failed.error} what={t("catalog.loadFailed")} retry={() => void failed.refetch()} websiteLink={websiteLink} />;
  }
  if (catalog.isPending || specs.isPending) return <PageLoader label={t("catalog.loading")} />;

  return (
    <div className="max-w-4xl space-y-6">
      <div>{back(t("catalog.product.back"))}</div>
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("catalog.import.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("catalog.import.intro")}</p>
      </header>
      <StepsBar label={t("catalog.import.steps")} steps={STEPS.map((each) => t(`catalog.import.step.${each}`))} current={STEPS.indexOf(step)} done={t("catalog.import.step.done")} className="flex-wrap" />
      {step === "file" && <FileStep flow={flow} />}
      {step === "match" && flow.sheet && <MatchStep flow={flow} sheet={flow.sheet} specs={specs.data} />}
      {step === "check" && flow.check.data && <CheckStep flow={flow} plan={flow.check.data} catalog={catalog.data} specs={specs.data} />}
      {step === "run" && flow.run && flow.check.data && <RunStep flow={flow} run={flow.run} plan={flow.check.data} specs={specs.data} seeProducts={back} />}
    </div>
  );
}

function FileStep({ flow }: { flow: Import }) {
  const { t } = useT();
  const { read } = flow;
  return (
    <Part id="import-file" title={t("catalog.import.file.label")} intro={t("catalog.import.file.hint")}>
      {read.isPending ? (
        <div className="grid min-h-40 place-items-center">
          <Loader label={t("catalog.import.file.reading")} />
        </div>
      ) : (
        <FileDropzone aria-label={t("catalog.import.file.label")} value={flow.files} onChange={flow.choose} accept={FILE_TYPES} maxSize={MAX_FILE_BYTES} maxFiles={1} />
      )}
      {read.isError && (
        <Alert variant="destructive">
          <AlertDescription>{t(`catalog.import.file.${read.error instanceof FileError ? read.error.problem : "unreadable"}`)}</AlertDescription>
        </Alert>
      )}
    </Part>
  );
}
