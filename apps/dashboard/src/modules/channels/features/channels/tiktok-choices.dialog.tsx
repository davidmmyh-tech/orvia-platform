import { Field, fieldAria, FormError, useFormMessage } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Switch } from "@orvistra/ui/ui/switch";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { SocialAccount } from "../../shared/channels.service";
import { isKnownAudience } from "./tiktok-choices.schema";
import { useTiktokChoices } from "./use-channels";

/**
 * TikTok's choices (social-publishing.md, What each channel accepts): who may see the posts and
 * whether people may comment, chosen by the person and never for them, with their agreement.
 * Made once; sent with every TikTok post. UI only; see useTiktokChoices.
 */
export function TiktokChoicesDialog({ workspaceId, account, onClose }: { workspaceId: string; account: SocialAccount; onClose: () => void }) {
  const { t } = useT();
  const { audiences, form, submit, saving } = useTiktokChoices(workspaceId, account, onClose);
  const { errors } = form.formState;
  const agreeError = useFormMessage(errors.agreed);
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("channels.tiktok.title")}</DialogTitle>
          <DialogDescription>{t("channels.tiktok.body")}</DialogDescription>
        </DialogHeader>
        {audiences.isPending && <Loader label={t("channels.tiktok.loading")} />}
        {audiences.isError && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              {t("channels.tiktok.loadFailed")}
              <Button variant="outline" size="sm" onClick={() => void audiences.refetch()}>
                {t("channels.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {audiences.data && (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <Field id="tiktok-audience" label={t("channels.tiktok.audience")} hint={t("channels.tiktok.audience.hint")} error={errors.audience}>
              <Controller
                control={form.control}
                name="audience"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...fieldAria("tiktok-audience", { hint: t("channels.tiktok.audience.hint"), error: errors.audience })} onBlur={field.onBlur} className="w-full">
                      <SelectValue placeholder={t("channels.tiktok.audience.choose")} />
                    </SelectTrigger>
                    <SelectContent>
                      {audiences.data.map((audience) => (
                        <SelectItem key={audience} value={audience}>
                          {isKnownAudience(audience) ? t(`channels.tiktok.audience.${audience}`) : audience}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Controller
              control={form.control}
              name="allowComments"
              render={({ field }) => (
                <div className="flex min-h-11 items-center justify-between gap-3">
                  <Label htmlFor="tiktok-comments" className="text-[15px] font-normal">
                    {t("channels.tiktok.comments")}
                  </Label>
                  <Switch id="tiktok-comments" checked={field.value} onCheckedChange={field.onChange} />
                </div>
              )}
            />
            <Controller
              control={form.control}
              name="agreed"
              render={({ field }) => (
                <div className="space-y-1.5">
                  <div className="flex min-h-11 items-start gap-2.5">
                    <Checkbox id="tiktok-agreed" className="mt-0.5" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} aria-invalid={agreeError ? true : undefined} aria-describedby={agreeError ? "tiktok-agreed-error" : undefined} />
                    <Label htmlFor="tiktok-agreed" className="text-[15px] leading-snug font-normal">
                      {t("channels.tiktok.agree")}
                    </Label>
                  </div>
                  {agreeError && (
                    <p id="tiktok-agreed-error" className="text-[13px] font-semibold text-error">
                      {agreeError}
                    </p>
                  )}
                </div>
              )}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                {t("channels.cancel")}
              </Button>
              <Button type="submit" loading={saving}>
                {t("channels.tiktok.save")}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
