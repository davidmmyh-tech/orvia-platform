import { Field, fieldAria, FormError, type FormMessage, TextField } from "@orvia/ui/app/form-field";
import { formatFileSize } from "@orvia/ui/lib/file-rules";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvia/ui/ui/select";
import type { CSSProperties } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { Brand, BrandColor, LogoSlot } from "../../shared/brand.service";
import { FilePicture, RemoveFileDialog, UploadZone } from "../../shared/file-parts";
import { hasPreview, previewFamily, useFontPreviews } from "../../shared/font-preview";
import { CAPS, colorTitle, colorValues, NONE, OTHER_FONT } from "./brand.schema";
import { ColorDialog } from "./color.dialog";
import { type OpenPart, useFontsForm, useRemoveColor } from "./use-brand";

/** The brand page's logos, colours and fonts. UI only; see use-brand. */

/** `style` shows an option as itself: a font's name in that font. */
type Option = { value: string; label: string; style?: CSSProperties };

/** One choice from a list. */
export function Choice({
  id,
  label,
  hint,
  error,
  options,
  value,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: FormMessage;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  const { t } = useT();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full" onBlur={onBlur} {...fieldAria(id, { hint, error })}>
          <SelectValue placeholder={t("brand.choose")} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} style={option.style}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** A colour as a square. The colour is the customer's own, so it is set in place, not from the theme. */
export function Swatch({ hex }: { hex: string | null }) {
  return (
    <span
      aria-hidden
      className="inline-block size-9 shrink-0 rounded-md border border-border"
      style={hex ? { backgroundColor: hex } : undefined}
    />
  );
}

const SLOTS = ["main", "dark"] as const satisfies readonly LogoSlot[];

/** The two logos. An empty slot takes a drop; a filled one is replaced or removed. */
export function LogosSection({
  workspaceId,
  logos,
  canEdit,
  leftBytes,
  open,
  setOpen,
}: {
  workspaceId: string;
  logos: Brand["logos"];
  canEdit: boolean;
  leftBytes: number | null;
  open: OpenPart;
  setOpen: (part: OpenPart) => void;
}) {
  const { t, locale } = useT();
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">{t("brand.logos.intro")}</p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {SLOTS.map((slot) => {
          const logo = logos[slot];
          const title = t(`brand.logo.${slot}`);
          const titleId = `brand-logo-${slot}-title`;
          const replacing = open === `logo:${slot}`;
          return (
            <li key={slot} className="space-y-3 rounded-lg border border-border p-4">
              <h3 id={titleId} className="font-medium">
                {title}
              </h3>
              {logo ? (
                <>
                  {/* Shown on the background it is for: white, or black for the dark one. */}
                  <div className={`flex h-32 items-center justify-center rounded-md border border-border p-3 ${slot === "dark" ? "bg-black" : "bg-white"}`}>
                    <FilePicture workspaceId={workspaceId} file={logo} name={title} className="max-h-full max-w-full" />
                  </div>
                  <p className="break-all text-[13px] text-muted-foreground" dir="auto">
                    {logo.name ?? t("brand.files.unnamed")} · {formatFileSize(logo.sizeBytes, locale)}
                  </p>
                </>
              ) : (
                !canEdit && <p className="text-muted-foreground">{t("brand.logo.empty")}</p>
              )}
              {canEdit && (!logo || replacing) && (
                <UploadZone
                  id={`brand-logo-${slot}`}
                  workspaceId={workspaceId}
                  leftBytes={leftBytes}
                  fields={{ kind: "logo", slot }}
                  labelledBy={titleId}
                  onDone={() => setOpen(null)}
                />
              )}
              {canEdit && logo && (
                <div className="flex flex-wrap gap-2">
                  {replacing ? (
                    <Button variant="outline" size="sm" onClick={() => setOpen(null)}>
                      {t("brand.cancel")}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={open !== null}
                      aria-label={t("brand.logo.replace.label", { slot: title })}
                      onClick={() => setOpen(`logo:${slot}`)}
                    >
                      {t("brand.logo.replace")}
                    </Button>
                  )}
                  <RemoveFileDialog workspaceId={workspaceId} file={logo} name={title} disabled={open !== null} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The colours: a summary row each, added and changed one at a time in a dialog. */
export function ColorsSection({
  workspaceId,
  colors,
  canEdit,
  open,
  setOpen,
}: {
  workspaceId: string;
  colors: BrandColor[];
  canEdit: boolean;
  open: OpenPart;
  setOpen: (part: OpenPart) => void;
}) {
  const { t } = useT();
  const { remove, removing, failed } = useRemoveColor(workspaceId);
  const busy = open !== null;
  const close = () => setOpen(null);
  const editing = colors.find((color) => open === `color:${color.id}`);
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">{t("brand.colors.intro")}</p>
      {failed && (
        <Alert variant="destructive">
          <AlertDescription>{t("brand.colors.removeFailed")}</AlertDescription>
        </Alert>
      )}
      {colors.length === 0 && <p className="text-muted-foreground">{t("brand.colors.none")}</p>}
      <ul className="space-y-2">
        {colors.map((color) => (
            <li
              key={color.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Swatch hex={color.hex} />
                <div className="min-w-0 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span dir="auto">{colorTitle(color)}</span>
                    {color.role && <Badge variant="info">{t(`brand.role.${color.role}`)}</Badge>}
                  </p>
                  {color.name && (
                    <p className="text-[13px] text-muted-foreground" dir="ltr">
                      {color.hex}
                    </p>
                  )}
                </div>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    aria-label={t("brand.color.edit.label", { color: colorTitle(color) })}
                    onClick={() => setOpen(`color:${color.id}`)}
                  >
                    {t("brand.edit")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    loading={removing === color.id}
                    aria-label={t("brand.color.remove.label", { color: colorTitle(color) })}
                    onClick={() => remove(color.id)}
                  >
                    {t("brand.remove")}
                  </Button>
                </div>
              )}
            </li>
        ))}
      </ul>
      {open === "color:new" && <ColorDialog workspaceId={workspaceId} colorId={null} values={colorValues()} onDone={close} />}
      {editing && <ColorDialog key={editing.id} workspaceId={workspaceId} colorId={editing.id} values={colorValues(editing)} onDone={close} />}
      {canEdit && (
        <Button variant="outline" disabled={busy} onClick={() => setOpen("color:new")}>
          {t("brand.colors.add")}
        </Button>
      )}
    </div>
  );
}

/** The two fonts: a locked summary, or their form. */
export function FontsSection({
  workspaceId,
  fonts,
  choices,
  editing,
  onDone,
}: {
  workspaceId: string;
  fonts: Brand["fonts"];
  choices: string[];
  editing: boolean;
  onDone: () => void;
}) {
  const { t } = useT();
  useFontPreviews([fonts.heading, fonts.body]);
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">{t("brand.fonts.intro")}</p>
      {editing ? (
        <FontsForm workspaceId={workspaceId} fonts={fonts} choices={choices} onDone={onDone} />
      ) : (
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {(["heading", "body"] as const).map((part) => (
            <div key={part}>
              <dt className="text-[13px] text-muted-foreground">{t(`brand.fonts.${part}`)}</dt>
              <dd className="font-medium" dir="auto">
                {fonts[part] ?? t("brand.fonts.notSet")}
              </dd>
              {hasPreview(fonts[part]) && (
                <dd className="mt-2">
                  <FontSample font={fonts[part]} part={part} />
                </dd>
              )}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * A font shown at work: a line in English and one in Arabic, as a heading or as body text. Both
 * lines are shown in either language of the page: a brand writes in both.
 */
function FontSample({ font, part }: { font: string; part: "heading" | "body" }) {
  const { t } = useT();
  const size = part === "heading" ? "text-2xl leading-snug font-bold" : "text-base leading-relaxed";
  return (
    <div
      data-testid={`brand-font-sample-${part}`}
      className="space-y-1 rounded-lg border border-border bg-muted/40 px-4 py-3"
      // The font is the customer's own choice, so it is set in place, not from the theme.
      style={{ fontFamily: previewFamily(font) }}
    >
      <p className={size} lang="en" dir="ltr">
        {t(`brand.fonts.sample.${part}.latin`)}
      </p>
      <p className={size} lang="ar" dir="rtl">
        {t(`brand.fonts.sample.${part}.arabic`)}
      </p>
    </div>
  );
}

function FontsForm({
  workspaceId,
  fonts,
  choices,
  onDone,
}: {
  workspaceId: string;
  fonts: Brand["fonts"];
  choices: string[];
  onDone: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = useFontsForm({ workspaceId, fonts, choices, onSaved: onDone });
  const { errors } = form.formState;
  // The whole list, so each name in the list is written in its own font.
  useFontPreviews(choices);
  const options = [
    { value: NONE, label: t("brand.fonts.none") },
    ...choices.map((font) => ({ value: font, label: font, style: { fontFamily: previewFamily(font) } })),
    { value: OTHER_FONT, label: t("brand.fonts.other") },
  ];
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {(["heading", "body"] as const).map((part) => (
        <div key={part} className="space-y-3">
          <Controller
            control={form.control}
            name={part}
            render={({ field }) => (
              <Choice
                id={`brand-font-${part}`}
                label={t(`brand.fonts.${part}`)}
                error={errors[part]}
                options={options}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
          {form.watch(part) === OTHER_FONT && (
            <TextField
              id={`brand-font-${part}-other`}
              label={`${t(`brand.fonts.${part}`)}: ${t("brand.fonts.otherName")}`}
              hint={t("brand.fonts.other.noPreview")}
              error={errors[`${part}Other`]}
              maxLength={CAPS.fontName}
              {...form.register(`${part}Other`)}
            />
          )}
          {hasPreview(form.watch(part)) && <FontSample font={form.watch(part)} part={part} />}
        </div>
      ))}
      <FormError error={errors.root} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {t("brand.save")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          {t("brand.cancel")}
        </Button>
      </div>
    </form>
  );
}
