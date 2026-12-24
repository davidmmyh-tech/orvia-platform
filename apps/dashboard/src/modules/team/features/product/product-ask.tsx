import { FormError } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { ImagePlus } from "lucide-react";
import { useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import type { TaskWork } from "../../shared/task.service";
import { useProductAsk } from "./use-product-ask";

/**
 * Asking the Product designer for a 3D model, as a form on the studio's page (team-roles.md, The
 * product studio): the photos of the product, from the workspace's files. A model always starts
 * from a photo, so there is nothing to describe. UI only; see useProductAsk.
 */
export function ProductAsk({ workspaceId, leftBytes, onAsked }: { workspaceId: string; leftBytes: number | null; onAsked: (asked: TaskWork) => void }) {
  const { t } = useT();
  const ask = useProductAsk(workspaceId, onAsked);
  const [picking, setPicking] = useState(false);
  const { errors } = ask.form.formState;
  const room = ask.maxPhotos - ask.photos.length;

  if (ask.options.isPending) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Loader label={t("team.product.ask.loading")} />
      </div>
    );
  }
  if (ask.options.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t("team.product.ask.loadFailed")}
          <Button variant="outline" size="sm" onClick={() => void ask.options.refetch()}>
            {t("team.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={ask.submit} noValidate>
      <FormError error={errors.root} />

      <p className="text-[13px] text-muted-foreground">{t("team.product.make.model3d.about")}</p>
      {/* Always there, so learning it cannot be made now moves nothing. */}
      <p role="status" className="min-h-5 text-[13px] font-semibold">
        {ask.available ? "" : t("team.product.unavailable")}
      </p>

      <section className="space-y-2" aria-labelledby="product-photos">
        <h3 id="product-photos" className="text-sm font-medium">
          {t("team.product.photos")}
        </h3>
        <p className="min-h-10 text-[13px] text-muted-foreground">
          {ask.maxPhotos === 0 ? t("team.product.photos.none") : ask.maxPhotos === 1 ? t("team.product.photos.one") : t("team.product.photos.hint", { recommended: String(ask.recommendedPhotos), max: String(ask.maxPhotos) })}
        </p>
        {/* A row of the same height with no photo, one, or all of them. */}
        <ul aria-label={t("team.product.photos.chosen", { count: String(ask.photos.length) })} className="flex min-h-16 flex-wrap items-center gap-2">
          {ask.photos.map((photo) => (
            <li key={photo.id}>
              <PictureTile workspaceId={workspaceId} fileId={photo.id} name={photo.name} onRemove={() => ask.removePhoto(photo.id)} />
            </li>
          ))}
          {room > 0 && (
            <li>
              <Button type="button" variant="outline" className="size-16 p-0" aria-label={t("team.product.photos.add")} title={t("team.product.photos.add")} onClick={() => setPicking(true)}>
                <ImagePlus aria-hidden />
              </Button>
            </li>
          )}
        </ul>
        <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
          {errors.fileIds ? t("team.product.photos.needed") : ""}
        </p>
      </section>

      <p className="min-h-10 text-[13px] text-muted-foreground">{t("team.product.cost.model3d")}</p>
      <div>
        <Button type="submit" loading={ask.asking}>
          {t("team.product.ask.send", { role: t("roles.product.name") })}
        </Button>
      </div>
      <FileLibraryDialog open={picking} onOpenChange={setPicking} workspaceId={workspaceId} max={room} alreadyAdded={ask.photos.map((photo) => photo.id)} leftBytes={leftBytes} onAdd={ask.addPhotos} />
    </form>
  );
}
