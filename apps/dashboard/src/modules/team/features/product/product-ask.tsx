import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { ImagePlus } from "lucide-react";
import { useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import type { TaskWork } from "../../shared/task.service";
import { PRODUCT_MAKES, PRODUCT_NOTE_MAX } from "./product-ask.schema";
import { useProductAsk } from "./use-product-ask";

/**
 * Asking the Product designer, as a form on the studio's page (team-roles.md, The Product
 * designer): what to make (product shots, or a 3D model), the photos of the product from the
 * workspace's files, and a note. A 3D model can be asked for in words alone. UI only; see
 * useProductAsk.
 */
export function ProductAsk({ workspaceId, leftBytes, onAsked }: { workspaceId: string; leftBytes: number | null; onAsked: (asked: TaskWork) => void }) {
  const { t } = useT();
  const ask = useProductAsk(workspaceId, onAsked);
  const [picking, setPicking] = useState(false);
  const { errors } = ask.form.formState;
  const noteHint = t(ask.make === "shots" ? "team.product.note.hint.shots" : "team.product.note.hint.model3d", { max: String(PRODUCT_NOTE_MAX) });
  const room = ask.maxPhotos - ask.photos.length;
  const here = ask.options.data?.[ask.make];
  const fromWords = ask.make === "model3d" && ask.options.data?.model3dFromWords;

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

      <div role="radiogroup" aria-label={t("team.product.make")} className="grid grid-cols-2 gap-1 rounded-xl bg-subtle p-1">
        {PRODUCT_MAKES.map((make) => (
          <Button key={make} type="button" role="radio" aria-checked={ask.make === make} variant={ask.make === make ? "outline" : "ghost"} className="min-h-11" onClick={() => ask.setMake(make)}>
            {t(`team.product.make.${make}`)}
          </Button>
        ))}
      </div>
      {/* Tall enough for the longer of the two, so choosing the other kind moves nothing. */}
      <p className="min-h-15 text-[13px] text-muted-foreground">{t(`team.product.make.${ask.make}.about`)}</p>
      <p role="status" className="min-h-5 text-[13px] font-semibold">
        {here && !here.available ? t("team.product.unavailable") : ""}
      </p>

      <section className="space-y-2" aria-labelledby="product-photos">
        <h3 id="product-photos" className="text-sm font-medium">
          {t("team.product.photos")}
        </h3>
        <p className="min-h-10 text-[13px] text-muted-foreground">
          {ask.maxPhotos === 0 ? t("team.product.photos.none") : ask.maxPhotos === 1 ? t("team.product.photos.one") : t("team.product.photos.hint", { recommended: String(ask.recommendedPhotos), max: String(ask.maxPhotos) })}
          {fromWords ? ` ${t("team.product.photos.orWords")}` : ""}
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

      <Field id="product-note" label={t(ask.make === "shots" ? "team.product.note.shots" : "team.product.note.model3d")} hint={noteHint} error={errors.note}>
        <Textarea {...fieldAria("product-note", { hint: noteHint, error: errors.note })} rows={3} dir="auto" maxLength={PRODUCT_NOTE_MAX} placeholder={t(`team.product.note.placeholder.${ask.make}`)} {...ask.form.register("note")} />
      </Field>

      <p className="min-h-10 text-[13px] text-muted-foreground">{t(`team.product.cost.${ask.make}`)}</p>
      <div>
        <Button type="submit" loading={ask.asking}>
          {t("team.product.ask.send", { role: t("roles.product.name") })}
        </Button>
      </div>
      <FileLibraryDialog open={picking} onOpenChange={setPicking} workspaceId={workspaceId} max={room} alreadyAdded={ask.photos.map((photo) => photo.id)} leftBytes={leftBytes} onAdd={ask.addPhotos} />
    </form>
  );
}
