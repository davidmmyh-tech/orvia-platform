import { FormError } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { WorkspaceFile } from "../../shared/brand.service";
import { FilePicture, Pager, RemoveFileDialog, UploadZone } from "../../shared/file-parts";
import { NONE, PHOTO_LABELS } from "./brand.schema";
import { Choice } from "../../shared/choice";
import { type OpenPart, usePhotoForm, usePhotos } from "./use-brand";

type Product = { id: string; name: string };

/** What a photo shows and which product it is of, in place of its details. UI only; see usePhotoForm. */
function PhotoForm({
  workspaceId,
  photo,
  products,
  onDone,
}: {
  workspaceId: string;
  photo: WorkspaceFile;
  products: Product[];
  onDone: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = usePhotoForm({
    workspaceId,
    photo,
    productIds: products.map((product) => product.id),
    onSaved: onDone,
  });
  const { errors } = form.formState;
  return (
    <form className="space-y-3" onSubmit={submit} noValidate>
      <Controller
        control={form.control}
        name="label"
        render={({ field }) => (
          <Choice
            id={`brand-photo-label-${photo.id}`}
            label={t("brand.photo.label")}
            error={errors.label}
            options={[NONE, ...PHOTO_LABELS].map((label) => ({ value: label, label: t(`brand.label.${label}`) }))}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      {products.length > 0 && (
        <Controller
          control={form.control}
          name="productId"
          render={({ field }) => (
            <Choice
              id={`brand-photo-product-${photo.id}`}
              label={t("brand.photo.product")}
              error={errors.productId}
              options={[
                { value: NONE, label: t("brand.photo.product.none") },
                ...products.map((product) => ({ value: product.id, label: product.name })),
              ]}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      )}
      <FormError error={errors.root} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending}>
          {t("brand.save")}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onDone}>
          {t("brand.cancel")}
        </Button>
      </div>
    </form>
  );
}

/** The photo library: a card each, its label and product edited one photo at a time. */
export function PhotosSection({
  workspaceId,
  canEdit,
  leftBytes,
  open,
  setOpen,
}: {
  workspaceId: string;
  canEdit: boolean;
  leftBytes: number | null;
  open: OpenPart;
  setOpen: (part: OpenPart) => void;
}) {
  const { t, locale } = useT();
  const { page, setPage, photos, products } = usePhotos(workspaceId);
  const busy = open !== null;
  const items = photos.data?.items ?? [];
  const productName = (id: string | null) => products.data?.find((product) => product.id === id)?.name;
  return (
    <div className="space-y-4">
      <p id="brand-photos-intro" className="text-muted-foreground">
        {t("brand.photos.intro")}
      </p>
      {canEdit && (
        <UploadZone
          id="brand-photos-upload"
          workspaceId={workspaceId}
          leftBytes={leftBytes}
          fields={{ kind: "photo" }}
          labelledBy="brand-photos-title"
        />
      )}
      {photos.isError && <p className="text-error">{t("brand.files.loadFailed")}</p>}
      {photos.isSuccess && items.length === 0 && <p className="text-muted-foreground">{t("brand.photos.none")}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((photo) => {
          const name = photo.name ?? t("brand.files.unnamed");
          const product = productName(photo.productId);
          return (
            <li key={photo.id} className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted">
                <FilePicture workspaceId={workspaceId} file={photo} name={name} className="size-full" />
              </div>
              <p className="break-all text-[13px] text-muted-foreground" dir="auto">
                {name} · {formatFileSize(photo.sizeBytes, locale)}
              </p>
              {open !== `photo:${photo.id}` ? null : products.isPending ? (
                <Loader className="min-h-40 justify-center" />
              ) : products.isError ? (
                <div className="space-y-3">
                  <Alert variant="destructive">
                    <AlertDescription>{t("brand.photo.products.loadFailed")}</AlertDescription>
                  </Alert>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => products.refetch()}>
                      {t("brand.retry")}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setOpen(null)}>
                      {t("brand.cancel")}
                    </Button>
                  </div>
                </div>
              ) : (
                <PhotoForm workspaceId={workspaceId} photo={photo} products={products.data} onDone={() => setOpen(null)} />
              )}
              {open === `photo:${photo.id}` ? null : (
                <>
                  <p className="flex flex-wrap items-center gap-2">
                    <Badge variant={photo.photoLabel ? "info" : "off"}>{t(`brand.label.${photo.photoLabel ?? NONE}`)}</Badge>
                    {product && (
                      <span className="text-[13px]" dir="auto">
                        {product}
                      </span>
                    )}
                  </p>
                  {canEdit && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        aria-label={t("brand.photo.edit.label", { name })}
                        onClick={() => setOpen(`photo:${photo.id}`)}
                      >
                        {t("brand.edit")}
                      </Button>
                      <RemoveFileDialog workspaceId={workspaceId} file={photo} name={name} disabled={busy} />
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {photos.data && (
        <Pager page={page} pageSize={photos.data.pageSize} total={photos.data.total} onPage={setPage} />
      )}
    </div>
  );
}
