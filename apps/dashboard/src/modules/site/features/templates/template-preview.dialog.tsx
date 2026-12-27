import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { TemplateKey } from "../../shared/site.service";
import { ChooseTemplateDialog } from "./choose-template.dialog";
import { type OfferedTemplate, useTemplatePreview, type useTemplates } from "./use-templates";

/**
 * One template in a dialog (sites/templates.md, "Changing template"): first its sample store
 * (demo.md), then, by a switch, the store itself drawn in it: its real page in a frame, told
 * which template to draw. Looking saves nothing; "Use …" asks to
 * confirm first. UI only; see use-templates.
 */
export function TemplatePreviewDialog({
  workspaceId,
  offered,
  viewing,
  current,
  isPublic,
  canEdit,
  link,
  onClose,
  onChanged,
}: {
  workspaceId: string;
  offered: OfferedTemplate[];
  viewing: OfferedTemplate;
  current: string;
  isPublic: boolean;
  canEdit: boolean;
  link: ReturnType<typeof useTemplates>["link"];
  onClose: () => void;
  onChanged: (left: TemplateKey) => void;
}) {
  const { t, locale } = useT();
  const previewUrl = link.data;
  const { setFrame } = useTemplatePreview(offered, viewing.key, previewUrl);
  const name = viewing.name[locale];
  const inUse = viewing.key === current;
  // The sample store first (a store with nothing in it yet looks bare in any template), then the person's own.
  const sample = viewing.demo ? `${viewing.demo}${locale === "ar" ? "/ar" : ""}` : null;
  const [shown, setShown] = useState<"sample" | "yours">(sample ? "sample" : "yours");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[90vh] w-[min(80rem,calc(100%-2rem))] max-w-none flex-col gap-4 sm:max-w-none">
        <DialogHeader className="pe-10">
          <DialogTitle>
            {shown === "sample" ? name : t("template.preview.title", { name })}
          </DialogTitle>
          <DialogDescription>
            {shown === "sample"
              ? t("template.preview.sampleNote", { name })
              : inUse
                ? t("template.using", { name })
                : t("template.preview.only")}
          </DialogDescription>
        </DialogHeader>
        {sample && (
          <Tabs
            value={shown}
            onValueChange={(value) => setShown(value === "yours" ? "yours" : "sample")}
          >
            <TabsList aria-label={t("template.preview.which")}>
              <TabsTrigger value="sample">{t("template.preview.sample")}</TabsTrigger>
              <TabsTrigger value="yours">{t("template.preview.yours")}</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-subtle">
          {shown === "sample" && sample ? (
            // Its sample store: the template with sample products and words. It acts on nothing.
            <iframe
              src={sample}
              title={t("template.preview.sampleTitle", { name })}
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              className="min-h-0 w-full flex-1 border-0 bg-white"
            />
          ) : previewUrl ? (
            // The store's real page. It may run its own scripts and nothing more: it cannot move this window.
            <iframe
              ref={setFrame}
              src={previewUrl}
              title={t("template.preview.title", { name })}
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              className="min-h-0 w-full flex-1 border-0 bg-white"
            />
          ) : link.isError ? (
            <div className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center text-sm text-muted-foreground">
              <p>
                {t("template.preview.failed")} {t(errorKeyOf(link.error))}
              </p>
              <Button variant="outline" size="sm" onClick={() => void link.refetch()}>
                {t("common.retry")}
              </Button>
            </div>
          ) : (
            <div className="m-auto p-6">
              <Loader label={t("template.preview.loading")} />
            </div>
          )}
        </div>

        {!inUse && canEdit && (
          <DialogFooter>
            <ChooseTemplateDialog
              workspaceId={workspaceId}
              templateKey={viewing.key}
              name={name}
              isPublic={isPublic}
              current={current as TemplateKey}
              onDone={onChanged}
            />
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
