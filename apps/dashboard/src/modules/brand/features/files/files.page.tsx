import { PageLoader } from "@orvistra/ui/app/loader";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { Box } from "lucide-react";
import { useT } from "@/lib/i18n";
import { ModelDownloadMenu, ModelViewDialog } from "@/lib/model/model-download";
import { fileUrl } from "../../shared/brand.service";
import { FilePicture, KeepFileButton, Pager, RemoveFileDialog } from "../../shared/file-parts";
import { FileDetailsDialog } from "./file-details.dialog";
import { FileVideoDialog } from "./file-video.dialog";
import { FileViewDialog } from "./file-view.dialog";
import { useFilesPage } from "./use-files-page";

/**
 * Every file the workspace keeps, a card each with its picture, name, description and size
 * (files-and-storage.md). A picture opens large when pressed. Who manages files changes a file's name and description, one file at a
 * time, and removes it. A 3D model is viewed here and downloaded in the format the person needs;
 * a video shows its poster and its length, and plays in a dialog when pressed.
 * Adding files is on Your brand. UI only; see use-files-page.
 */
export function FilesPage({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const { page, setPage, files } = useFilesPage(workspaceId);

  if (files.isPending) return <PageLoader />;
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
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.items.map((file) => {
            const name = file.name ?? t("brand.files.unnamed");
            const url = fileUrl(workspaceId, file, false);
            return (
              <li key={file.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
                <div className="relative flex aspect-square items-center justify-center overflow-hidden border-b border-border bg-muted">
                  {file.kind === "generated_model" ? (
                    <>
                      <Box aria-hidden className="size-10 text-muted-foreground" />
                      <span className="sr-only">{t("brand.files.model")}</span>
                    </>
                  ) : file.kind === "generated_video" ? (
                    <FileVideoDialog
                      workspaceId={workspaceId}
                      file={file}
                      name={name}
                      className="relative size-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    />
                  ) : (
                    <FileViewDialog
                      workspaceId={workspaceId}
                      file={file}
                      name={name}
                      className="size-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <FilePicture workspaceId={workspaceId} file={file} name="" className="size-full" />
                    </FileViewDialog>
                  )}
                  <Badge variant="off" className="pointer-events-none absolute inset-s-2 top-2">
                    {t(`brand.files.kind.${file.kind}`)}
                  </Badge>
                </div>
                <div className="min-w-0 flex-1 space-y-1 px-4 pt-4">
                  <p className="line-clamp-2 break-all font-medium" dir="auto">
                    {name}
                  </p>
                  {file.description && (
                    <p className="line-clamp-3 text-[13px] wrap-anywhere" dir="auto">
                      {file.description}
                    </p>
                  )}
                  <p className="text-[13px] text-muted-foreground">
                    {formatFileSize(file.sizeBytes, locale)} · {date.format(new Date(file.createdAt))}
                    {file.uploadedByName && <> · {t("brand.files.addedBy", { name: file.uploadedByName })}</>}
                  </p>
                  {file.expiresAt && (
                    <Badge variant="warn">{t("brand.files.expires", { date: date.format(new Date(file.expiresAt)) })}</Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-start gap-2 p-4">
                  {file.expiresAt && data.canManage && <KeepFileButton workspaceId={workspaceId} file={file} name={name} />}
                  {file.kind === "generated_model" ? (
                    <>
                      <ModelViewDialog url={url} name={name} />
                      <ModelDownloadMenu url={url} name={name} />
                    </>
                  ) : (
                    <Button asChild variant="outline" size="sm">
                      <a href={`${url}?download=1`} aria-label={t("brand.files.download.label", { name })}>
                        {t("brand.files.download")}
                      </a>
                    </Button>
                  )}
                  {data.canManage && <FileDetailsDialog workspaceId={workspaceId} file={file} name={name} />}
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
