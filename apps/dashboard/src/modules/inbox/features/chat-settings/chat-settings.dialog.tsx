import { errorKeyOf } from "@orvistra/api-client/form";
import { FormError } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { WeekHours } from "@orvistra/ui/app/week-hours";
import { dayProblem } from "@orvistra/ui/lib/week-hours";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { Controller, useWatch } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { useChatSettings } from "./use-chat-settings";

/** The store's chat switch and hours (sites/messages.md). Members see them; the owner and admins change them. UI only; see useChatSettings. */
export function ChatSettingsDialog({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const chat = useChatSettings(workspaceId, open);
  const { form } = chat;
  const { errors } = form.formState;
  const days = useWatch({ control: form.control, name: "hours.days" });

  const onOpenChange = (next: boolean) => {
    if (!next && chat.pending) return;
    if (!next) {
      chat.cancelEdit();
      chat.resetSave();
    }
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Settings2 aria-hidden />
          {t("inbox.settings.open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("inbox.settings.title")}</DialogTitle>
          <DialogDescription>{t("inbox.settings.description")}</DialogDescription>
        </DialogHeader>

        {chat.settings.isPending ? (
          <div className="flex min-h-72 items-center justify-center">
            <Loader />
          </div>
        ) : chat.settings.isError ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>
                {t("inbox.settings.loadFailed")} {t(errorKeyOf(chat.settings.error))}
              </span>
              <Button variant="outline" size="sm" onClick={() => void chat.settings.refetch()}>
                {t("common.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : chat.saved ? (
          <div className="space-y-4">
            <p role="status">{t("inbox.settings.saved")}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("inbox.settings.close")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={chat.submit} noValidate>
            {!canManage && <p className="text-muted-foreground">{t("inbox.settings.membersNote")}</p>}
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="chat-enabled">{t("inbox.settings.enabled")}</Label>
              <Controller control={form.control} name="enabled" render={({ field }) => <Switch id="chat-enabled" checked={field.value} onCheckedChange={field.onChange} disabled={!canManage || chat.pending} />} />
            </div>

            <fieldset className="space-y-2">
              <legend className="font-medium">{t("inbox.settings.hours")}</legend>
              <p className="text-[13px] text-muted-foreground">{t("inbox.settings.hours.hint")}</p>
              <WeekHours
                days={days}
                editing={chat.editing}
                problem={chat.editing && errors.hours?.days?.[chat.editing] ? dayProblem(days[chat.editing]) : null}
                canEdit={canManage}
                disabled={chat.pending}
                noneLabel={t("inbox.settings.day.none")}
                onEdit={chat.edit}
                onChange={(day, spans) => form.setValue(`hours.days.${day}`, spans)}
                onDone={() => void chat.doneEdit()}
                onCancel={chat.cancelEdit}
              />
            </fieldset>

            <FormError error={errors.root} />
            {canManage && (
              <DialogFooter>
                <Button type="submit" loading={chat.pending} disabled={chat.editing !== null}>
                  {t("inbox.settings.save")}
                </Button>
              </DialogFooter>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

