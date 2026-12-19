import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@orvistra/ui/ui/dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import { Box, Download } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { modelQuery } from "./load-model";
import { MODEL_FORMATS, type ModelFormat, modelFileName } from "./model-formats";
import { ModelPanel } from "./model-panel";

/**
 * Downloading a 3D model in the format the person needs (files-and-storage.md): the file as the
 * team made it (GLB), or written from it in the browser for the others. A failed download says
 * so under the button, in a place that is always there. `url` is the model's file, `name` what
 * the download is called.
 */
export function ModelDownloadMenu({ url, name }: { url: string; name: string }) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState<ModelFormat | null>(null);
  const [failed, setFailed] = useState(false);

  const save = async (format: ModelFormat) => {
    setSaving(format);
    setFailed(false);
    try {
      // The file is read once for the viewer and every format.
      const loaded = await queryClient.fetchQuery(modelQuery(url));
      const { exportModel, saveBlob } = await import("./model-export");
      saveBlob(await exportModel(loaded, format), modelFileName(name, format));
    } catch {
      setFailed(true);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="relative">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="sm" loading={saving !== null} aria-label={t("model.download.label", { name })}>
            <Download aria-hidden />
            {t("model.download")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel>{t("model.download.as")}</DropdownMenuLabel>
          {MODEL_FORMATS.map((format) => (
            <DropdownMenuItem key={format} className="flex-col items-start gap-0.5" onSelect={() => void save(format)}>
              <span className="font-semibold uppercase" dir="ltr">
                {format}
              </span>
              <span className="text-[13px] text-muted-foreground">{t(`model.format.${format}`)}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Placed over the row's edge, so it pushes nothing. */}
      {failed && (
        <p role="alert" className="absolute end-0 top-full z-10 mt-1 w-56 rounded-lg border bg-card px-3 py-2 text-[13px] font-semibold text-error">
          {t("model.download.failed")}
        </p>
      )}
    </div>
  );
}

/** A button that opens a 3D model on its stage, to turn and zoom. */
export function ModelViewDialog({ url, name }: { url: string; name: string }) {
  const { t } = useT();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={t("model.open.label", { name })}>
          <Box aria-hidden />
          {t("model.open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle dir="auto">{name}</DialogTitle>
          <DialogDescription>{t("model.hint")}</DialogDescription>
        </DialogHeader>
        <ModelPanel url={url} label={name} />
      </DialogContent>
    </Dialog>
  );
}
