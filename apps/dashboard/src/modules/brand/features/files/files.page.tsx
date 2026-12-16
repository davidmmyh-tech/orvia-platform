import { formatFileSize } from "@orvia/ui/lib/file-rules";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { ModelDownloadMenu, ModelViewDialog } from "@/lib/model/model-download";
import { fileUrl } from "../../shared/brand.service";
import { FilePicture, KeepFileButton, Pager, RemoveFileDialog } from "../../shared/file-parts";
import { useFilesPage } from "./use-files-page";

/**
 * Every file the workspace keeps, with its size, and removing one (files-and-storage.md). A 3D
 * model is viewed here and downloaded in the format the person needs. Adding files is on Your
 * brand. UI only; see use-files-page.
 */
export function FilesPage({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const { page, setPage, files } = useFilesPage(workspaceId);

  if (files.isPending) return <p className="text-muted-foreground">{t("common.loading")}</p>;
  if (files.isError)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {t("brand.files.loadFailed")}
          <Button variant="outline" size="sm" onClick={() => files.refetch()}>
            {t("brand.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  const { data } = files;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("brand.files.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("brand.files.intro")}</p>
        <p className="text-[13px] font-semibold" role="status">
          {t("brand.files.workspaceUses", { size: formatFileSize(data.workspaceBytes, locale) })}
        </p>
      </header>

      {data.total === 0 ? (
        <div className="space-y-3">
          <p className="text-muted-foreground">{t("brand.files.none")}</p>
          <Button asChild variant="outline">
            <Link to="/w/$workspaceId/brand" params={{ workspaceId }}>
              {t("brand.files.toBrand")}
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-2">
          {data.items.map((file) => {
            const name = file.name ?? t("brand.files.unnamed");
            return (
              <li
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                    <FilePicture workspaceId={workspaceId} file={file} name="" className="size-full" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="break-all" dir="auto">
                        {name}
                      </span>
                      <Badge variant="off">{t(`brand.files.kind.${file.kind}`)}</Badge>
                      {file.expiresAt && (
                        <Badge variant="warn">
                          {t("brand.files.expires", { date: date.format(new Date(file.expiresAt)) })}
                        </Badge>
                      )}
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      {formatFileSize(file.sizeBytes, locale)} · {date.format(new Date(file.createdAt))}
                      {file.uploadedByName && <> · {t("brand.files.addedBy", { name: file.uploadedByName })}</>}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  {file.expiresAt && data.canManage && (
                    <KeepFileButton workspaceId={workspaceId} file={file} name={name} />
                  )}
                  {file.kind === "generated_model" ? (
                    <>
                      <ModelViewDialog url={fileUrl(workspaceId, file, false)} name={name} />
                      <ModelDownloadMenu url={fileUrl(workspaceId, file, false)} name={name} />
                    </>
                  ) : (
                    <Button asChild variant="outline" size="sm">
                      <a
                        href={`${fileUrl(workspaceId, file, false)}?download=1`}
                        aria-label={t("brand.files.download.label", { name })}
                      >
                        {t("brand.files.download")}
                      </a>
                    </Button>
                  )}
                  {data.canManage && <RemoveFileDialog workspaceId={workspaceId} file={file} name={name} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
    </div>
  );
}
