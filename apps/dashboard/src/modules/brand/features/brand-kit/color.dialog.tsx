import { ColorPicker } from "@orvistra/ui/app/color-picker";
import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { readableOn } from "@orvistra/ui/lib/color";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Pipette } from "lucide-react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { CAPS, COLOR_ROLES, type ColorValues, NONE, normalizeHex } from "./brand.schema";
import { Choice } from "../../shared/choice";
import { useColorForm, useScreenColor } from "./use-brand";

/**
 * One colour, added or changed: picked by eye on the square and the strip, typed as a hex code, or
 * taken from anywhere on the screen (a logo, a website) where the browser can. The three stay in
 * step, and the tile shows the colour as it will look. UI only; see use-brand.
 */
export function ColorDialog({
  workspaceId,
  colorId,
  values,
  onDone,
}: {
  workspaceId: string;
  /** Null: a new colour. */
  colorId: string | null;
  values: ColorValues;
  onDone: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = useColorForm({ workspaceId, colorId, values, onSaved: onDone });
  const screen = useScreenColor();
  const { errors, isSubmitted } = form.formState;
  const hex = normalizeHex(form.watch("hex"));
  const name = form.watch("name").trim();
  const setHex = (next: string) => form.setValue("hex", next, { shouldDirty: true, shouldValidate: isSubmitted });

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onDone()}>
      <DialogContent closeLabel={t("ui.close")} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(colorId ? "brand.color.edit.title" : "brand.color.add.title")}</DialogTitle>
          <DialogDescription>{t("brand.color.dialog.description")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={submit} noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-3">
              <ColorPicker value={hex} onChange={setHex} />
              {screen.available && (
                <Button type="button" variant="outline" size="sm" onClick={() => void screen.pick().then((picked) => picked && setHex(picked))}>
                  <Pipette aria-hidden />
                  {t("brand.color.pickScreen")}
                </Button>
              )}
            </div>
            <div className="space-y-4">
              {/* The colour is the customer's own, so it is set in place, not from the theme. */}
              <div
                data-testid="brand-color-preview"
                className="flex h-24 flex-col justify-end rounded-lg border border-border p-3"
                style={hex ? { backgroundColor: hex, color: readableOn(hex) } : undefined}
              >
                {hex ? (
                  <>
                    <span className="truncate font-display text-lg font-semibold" dir="auto">
                      {name || t("brand.color.preview.sample")}
                    </span>
                    <span className="text-[13px]" dir="ltr">
                      {hex}
                    </span>
                  </>
                ) : (
                  <span className="text-[13px] text-muted-foreground">{t("brand.color.preview.empty")}</span>
                )}
              </div>
              <TextField
                id="brand-color-hex"
                label={t("brand.color.hex")}
                hint={t("brand.color.hex.hint")}
                error={errors.hex}
                dir="ltr"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={7}
                {...form.register("hex")}
              />
              <TextField id="brand-color-name" label={t("brand.color.name")} error={errors.name} maxLength={CAPS.colorName} autoComplete="off" {...form.register("name")} />
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Choice
                    id="brand-color-role"
                    label={t("brand.color.role")}
                    hint={t("brand.color.role.hint")}
                    error={errors.role}
                    options={[NONE, ...COLOR_ROLES].map((role) => ({ value: role, label: t(`brand.role.${role}`) }))}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </div>
          </div>
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
              {t("brand.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("brand.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
