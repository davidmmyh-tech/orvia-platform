import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useEffect, useState } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { WorkspaceFile } from "../../shared/brand.service";
import { Choice } from "../../shared/choice";
import { NONE, PHOTO_LABELS } from "../../shared/photo.schema";
import { FILE_CAPS, isPhoto } from "./file-details.schema";
import { type Product, useFileDetails, useFileProducts } from "./use-file-details";

/** The form itself, inside the open dialog. `onSaving` tells the dialog while a save runs, so it stays open. */
function FileDetailsForm({
  workspaceId,
  file,
  products,
  onSaving,
  onDone,
}: {
  workspaceId: string;
  file: WorkspaceFile;
  products: readonly Product[];
  onSaving: (saving: boolean) => void;
  onDone: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = useFileDetails({
    workspaceId,
    file,
    products,
    onSaved: onDone,
  });
  useEffect(() => onSaving(pending), [onSaving, pending]);
  const { errors } = form.formState;
  const descriptionId = `file-description-${file.id}`;
  const descriptionHint = t("brand.files.edit.description.hint");
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <TextField
        id={`file-name-${file.id}`}
        label={t("brand.files.edit.name")}
        hint={t("brand.files.edit.name.hint")}
        error={errors.name}
        dir="auto"
        autoComplete="off"
        maxLength={FILE_CAPS.name}
        {...form.register("name")}
      />
      <Field
        id={descriptionId}
        label={t("brand.files.edit.description")}
        hint={descriptionHint}
        error={errors.description}
      >
        <Textarea
          rows={4}
          dir="auto"
          maxLength={FILE_CAPS.description}
          {...fieldAria(descriptionId, { hint: descriptionHint, error: errors.description })}
          {...form.register("description")}
        />
      </Field>
      {isPhoto(file) && (
        <Controller
          control={form.control}
          name="label"
          render={({ field }) => (
            <Choice
              id={`file-label-${file.id}`}
              label={t("brand.photo.label")}
              error={errors.label}
              options={[NONE, ...PHOTO_LABELS].map((label) => ({
                value: label,
                label: t(`brand.label.${label}`),
              }))}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      )}
      {isPhoto(file) && products.length > 0 && (
        <Controller
          control={form.control}
          name="productId"
          render={({ field }) => (
            <Choice
              id={`file-product-${file.id}`}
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
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          {t("brand.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("brand.files.edit.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * The open dialog: one dialog whatever it holds. A photo's form waits for the brief's products,
 * and says so when they cannot be read. It cannot be closed while a save runs.
 */
function OpenFileDetails({
  workspaceId,
  file,
  onDone,
}: {
  workspaceId: string;
  file: WorkspaceFile;
  onDone: () => void;
}) {
  const { t } = useT();
  const products = useFileProducts(workspaceId, file);
  const [saving, setSaving] = useState(false);
  const form = (list: readonly Product[]) => (
    <FileDetailsForm
      workspaceId={workspaceId}
      file={file}
      products={list}
      onSaving={setSaving}
      onDone={onDone}
    />
  );
  return (
    <Dialog open onOpenChange={(next) => !next && !saving && onDone()}>
      <DialogContent
        closeLabel={t("ui.close")}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{t("brand.files.edit.title")}</DialogTitle>
          <DialogDescription>{t("brand.files.edit.intro")}</DialogDescription>
        </DialogHeader>
        {!isPhoto(file) ? (
          form([])
        ) : products.isPending ? (
          <Loader className="min-h-64 justify-center" />
        ) : products.isError ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              {t("brand.photo.products.loadFailed")}
              <Button variant="outline" size="sm" onClick={() => products.refetch()}>
                {t("brand.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          form(products.data)
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * The Edit button of one file, and the dialog it opens: its name and description, and for a photo
 * what it shows and the product it is linked to. The form is made when the dialog opens, so it
 * starts from the file as it is then. UI only; see use-file-details.
 */
export function FileDetailsDialog({
  workspaceId,
  file,
  name,
}: {
  workspaceId: string;
  file: WorkspaceFile;
  name: string;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={t("brand.files.edit.label", { name })}
        onClick={() => setOpen(true)}
      >
        {t("brand.files.edit")}
      </Button>
      {open && (
        <OpenFileDetails workspaceId={workspaceId} file={file} onDone={() => setOpen(false)} />
      )}
    </>
  );
}
