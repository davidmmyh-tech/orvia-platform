import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { customPagePath } from "@orvistra/templates";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { PAGE_STATE_TONE } from "../../shared/page-state";
import type { StorePage, StorePageSummary } from "../../shared/pages.service";
import { NewPageDialog } from "./new-page.dialog";
import { useDeletePage, usePages } from "./use-pages";

/** A store's custom pages (sites/custom-pages.md): each with its state and address, and the way to add one. UI only. */
export function PagesPage({
  workspaceId,
  back,
  pageLink,
  onCreated,
}: {
  workspaceId: string;
  back: (label: string) => ReactNode;
  pageLink: (pageId: string, label: string) => ReactNode;
  onCreated: (page: StorePage) => void;
}) {
  const { t, locale } = useT();
  const { list, store } = usePages(workspaceId);
  const [deleting, setDeleting] = useState<StorePageSummary | null>(null);
  const error = list.error ?? store.error;
  if (error) {
    const notSetUp = error instanceof ApiError && error.errorCode === "store_not_set_up";
    return (
      <Alert variant={notSetUp ? "default" : "destructive"}>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>
            {notSetUp ? t("pages.notSetUp") : `${t("pages.loadFailed")} ${t(errorKeyOf(error))}`}
          </span>
          {notSetUp ? (
            back(t("site.editor.back"))
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void Promise.all([list.refetch(), store.refetch()])}
            >
              {t("common.retry")}
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  if (!list.data || !store.data) return <PageLoader label={t("pages.loading")} />;
  const { items, canAdd, canEdit } = list.data;
  const name = (page: StorePageSummary) => page.title[locale] || page.title.en || page.title.ar;
  return (
    <div className="max-w-3xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="-ms-2">{back(t("site.editor.back"))}</div>
          <h1 className="font-display text-2xl font-semibold">{t("pages.title")}</h1>
          <p className="max-w-prose text-muted-foreground">
            {t(canEdit ? "pages.intro" : "pages.intro.member")}
          </p>
        </div>
        {canEdit && canAdd && (
          <NewPageDialog
            workspaceId={workspaceId}
            language={store.data.defaultLanguage ?? "en"}
            onCreated={onCreated}
          />
        )}
      </header>
      {canEdit && !canAdd && (
        <Alert>
          <AlertDescription>{t("pages.full")}</AlertDescription>
        </Alert>
      )}
      {items.length === 0 ? (
        <div className="rounded-2xl border bg-card px-6 py-10 text-center">
          <h2 className="text-lg font-semibold">{t("pages.empty.title")}</h2>
          <p className="mx-auto mt-1 max-w-md text-muted-foreground">
            {t(canEdit ? "pages.empty.body" : "pages.empty.member")}
          </p>
        </div>
      ) : (
        <ul
          aria-label={t("pages.title")}
          className="divide-y overflow-clip rounded-2xl border bg-card"
        >
          {items.map((page) => (
            <li key={page.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  <bdi>{name(page)}</bdi>
                </span>
                <span className="block text-[13px] text-muted-foreground">
                  {t(`pages.kind.${page.kind}`)} · <bdi dir="ltr">{customPagePath(page.slug)}</bdi>
                </span>
              </span>
              {page.inMenu && <Badge variant="info">{t("pages.inMenu")}</Badge>}
              <Badge variant={PAGE_STATE_TONE[page.state]}>{t(`pages.state.${page.state}`)}</Badge>
              {pageLink(page.id, t(canEdit ? "pages.edit" : "pages.look"))}
              {canEdit && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("pages.delete.open", { title: name(page) })}
                  onClick={() => setDeleting(page)}
                >
                  <Trash2 aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <DeletePageDialog
          workspaceId={workspaceId}
          page={deleting}
          title={name(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function DeletePageDialog({
  workspaceId,
  page,
  title,
  onClose,
}: {
  workspaceId: string;
  page: StorePageSummary;
  title: string;
  onClose: () => void;
}) {
  const { t } = useT();
  const remove = useDeletePage(workspaceId, onClose);
  return (
    <Dialog open onOpenChange={(open) => !open && !remove.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("pages.delete.title", { title })}</DialogTitle>
          <DialogDescription>
            {t(page.state === "draft" ? "pages.delete.body" : "pages.delete.body.public")}
          </DialogDescription>
        </DialogHeader>
        {remove.isError && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(remove.error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={remove.isPending} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="destructive"
            loading={remove.isPending}
            onClick={() => remove.mutate(page.id)}
          >
            {t("pages.delete.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
