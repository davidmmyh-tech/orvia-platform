import { FileDropzone } from "@orvistra/ui/app/file-dropzone";
import { Field, fieldAria, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { ImageIcon, Link2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller, type FieldError, useFieldArray, type UseFormReturn } from "react-hook-form";
import { useT } from "@/lib/i18n";
import {
  emptyReference,
  MAX_REFERENCES,
  PICTURE_MAX_BYTES,
  PICTURE_TYPES,
  REFERENCE_NOTE_MAX,
  REFERENCE_URL_MAX,
  type ReferenceValues,
} from "./design-request.schema";

type WithReferences = { references: ReferenceValues[] };
type ReferenceErrors = { url?: FieldError; note?: FieldError; picture?: FieldError } | undefined;

/**
 * A form's references (sites/custom-designs.md): a summary row each, opened one at a time with Done
 * and Cancel. Cancel puts a reference back as it was, and takes a just-added one away; one with an
 * error opens by itself. Both the request and the changes forms use it. UI only.
 */
export function ReferenceList<T extends WithReferences>({
  form: given,
  idPrefix,
}: {
  form: UseFormReturn<T>;
  idPrefix: string;
}) {
  const form = given as unknown as UseFormReturn<WithReferences>;
  const { t } = useT();
  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "references",
  });
  const [open, setOpen] = useState<{ index: number; before: ReferenceValues | null } | null>(null);
  const errors = form.formState.errors.references as
    (ReferenceErrors[] & { message?: string; root?: FieldError }) | undefined;

  // A reference with an error opens by itself after a send (checked once per send, while rendering).
  const submits = form.formState.submitCount;
  const [seenSubmits, setSeenSubmits] = useState(submits);
  if (submits !== seenSubmits) {
    setSeenSubmits(submits);
    const index = !open && Array.isArray(errors) ? errors.findIndex((error) => error !== undefined) : -1;
    if (index >= 0) setOpen({ index, before: form.getValues(`references.${index}`) });
  }

  const add = () => {
    append(emptyReference());
    setOpen({ index: fields.length, before: null });
  };
  const done = async () => {
    if (!open) return;
    if (await form.trigger(`references.${open.index}`)) setOpen(null);
  };
  const cancel = () => {
    if (!open) return;
    if (open.before === null) remove(open.index);
    else update(open.index, open.before);
    form.clearErrors(`references.${open.index}`);
    setOpen(null);
  };

  const listError = errors?.message ?? errors?.root?.message;
  return (
    <div className="space-y-3">
      {fields.length > 0 && (
        <ol className="divide-y overflow-clip rounded-xl border">
          {fields.map((field, index) => {
            const value = form.watch(`references.${index}`);
            const number = index + 1;
            if (open?.index === index)
              return (
                <ReferenceEditor
                  key={field.id}
                  form={form}
                  index={index}
                  idPrefix={idPrefix}
                  errors={errors?.[index]}
                  onDone={done}
                  onCancel={cancel}
                />
              );
            return (
              <li key={field.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {t("design.form.reference.number", { number })}
                  </span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    <bdi>{value.note || t("design.form.reference.empty")}</bdi>
                  </span>
                  <span className="mt-1 flex flex-wrap gap-3 text-[13px] text-muted-foreground">
                    {value.url && (
                      <span className="flex min-w-0 items-center gap-1">
                        <Link2 aria-hidden className="size-3.5 shrink-0" />
                        <bdi dir="ltr" className="truncate">
                          {value.url}
                        </bdi>
                      </span>
                    )}
                    {value.picture && (
                      <span className="flex min-w-0 items-center gap-1">
                        <ImageIcon aria-hidden className="size-3.5 shrink-0" />
                        <bdi dir="ltr" className="truncate">
                          {value.picture.name}
                        </bdi>
                      </span>
                    )}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={open !== null}
                  onClick={() => setOpen({ index, before: value })}
                >
                  {t("design.form.reference.edit")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={open !== null}
                  aria-label={t("design.form.reference.remove", { number })}
                  onClick={() => remove(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            );
          })}
        </ol>
      )}
      {listError && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {t(listError as never)}
        </p>
      )}
      {fields.length < MAX_REFERENCES && (
        <Button type="button" variant="outline" size="sm" disabled={open !== null} onClick={add}>
          <Plus aria-hidden />
          {t("design.form.reference.add")}
        </Button>
      )}
    </div>
  );
}

function ReferenceEditor({
  form,
  index,
  idPrefix,
  errors,
  onDone,
  onCancel,
}: {
  form: UseFormReturn<WithReferences>;
  index: number;
  idPrefix: string;
  errors: ReferenceErrors;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const id = `${idPrefix}-reference-${index}`;
  return (
    <li className="space-y-4 bg-subtle/40 px-4 py-4">
      <p className="font-medium">{t("design.form.reference.number", { number: index + 1 })}</p>
      <TextField
        id={`${id}-url`}
        label={t("design.form.url")}
        hint={t("design.form.url.hint")}
        dir="ltr"
        inputMode="url"
        maxLength={REFERENCE_URL_MAX}
        error={errors?.url}
        {...form.register(`references.${index}.url`)}
      />
      <Field
        id={`${id}-picture`}
        label={t("design.form.picture")}
        hint={t("design.form.picture.hint")}
        error={errors?.picture}
      >
        <Controller
          control={form.control}
          name={`references.${index}.picture`}
          render={({ field }) => (
            <FileDropzone
              {...fieldAria(`${id}-picture`, {
                hint: t("design.form.picture.hint"),
                error: errors?.picture,
              })}
              id={`${id}-picture`}
              value={field.value ? [field.value] : []}
              onChange={(files) => field.onChange(files[0] ?? null)}
              onBlur={field.onBlur}
              accept={PICTURE_TYPES}
              maxSize={PICTURE_MAX_BYTES}
              maxFiles={1}
            />
          )}
        />
      </Field>
      <Field id={`${id}-note`} label={t("design.form.note")} error={errors?.note}>
        <Textarea
          {...fieldAria(`${id}-note`, { error: errors?.note })}
          id={`${id}-note`}
          dir="auto"
          rows={3}
          maxLength={REFERENCE_NOTE_MAX}
          {...form.register(`references.${index}.note`)}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          {t("design.form.reference.cancel")}
        </Button>
        <Button type="button" size="sm" onClick={onDone}>
          {t("design.form.reference.done")}
        </Button>
      </div>
    </li>
  );
}
