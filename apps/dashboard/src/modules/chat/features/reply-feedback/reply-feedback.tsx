import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { cn } from "@orvistra/ui/lib/utils";
import { Flag, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { ChatMessage } from "../../shared/chat.service";
import { MAX_REPORT_NOTES, REPORT_REASONS } from "./reply-feedback.schema";
import { useReplyFeedback } from "./use-reply-feedback";

/**
 * Under a reply: rate it in one tap, or report it with a reason (output-feedback.md). The
 * person's own rating stays marked. UI only; see useReplyFeedback.
 */
export function ReplyFeedback({
  workspaceId,
  conversationId,
  message,
}: {
  workspaceId: string;
  conversationId: string;
  message: ChatMessage;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const feedback = useReplyFeedback(workspaceId, conversationId, message, () => setOpen(false));
  const errors = feedback.form.formState.errors;
  const id = `report-${message.id}`;
  return (
    <div className="mt-1 flex items-center gap-0.5">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("chat.feedback.good")}
        aria-pressed={feedback.rating === "good"}
        disabled={feedback.pending}
        onClick={() => feedback.rate("good")}
        className="text-muted-foreground aria-pressed:text-foreground"
      >
        <ThumbsUp aria-hidden className={cn(feedback.rating === "good" && "fill-current")} />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("chat.feedback.notGood")}
        aria-pressed={feedback.rating === "not_good"}
        disabled={feedback.pending}
        onClick={() => feedback.rate("not_good")}
        className="text-muted-foreground aria-pressed:text-foreground"
      >
        <ThumbsDown
          aria-hidden
          className={cn(feedback.rating === "not_good" && "fill-current")}
        />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) feedback.reset();
          setOpen(next);
        }}
      >
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" className="text-muted-foreground">
            <Flag aria-hidden />
            {feedback.reported ? t("chat.feedback.reported") : t("chat.feedback.report")}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <form onSubmit={feedback.submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t("chat.feedback.report.title")}</DialogTitle>
              <DialogDescription>{t("chat.feedback.report.body")}</DialogDescription>
            </DialogHeader>
            <Field id={`${id}-reason`} label={t("chat.feedback.reason")} error={errors.reason}>
              <Controller
                control={feedback.form.control}
                name="reason"
                render={({ field }) => (
                  <Select value={field.value ?? ""} onValueChange={field.onChange}>
                    <SelectTrigger
                      className="w-full"
                      onBlur={field.onBlur}
                      {...fieldAria(`${id}-reason`, { error: errors.reason })}
                    >
                      <SelectValue placeholder={t("chat.feedback.reason.choose")} />
                    </SelectTrigger>
                    <SelectContent>
                      {REPORT_REASONS.map((reason) => (
                        <SelectItem key={reason} value={reason}>
                          {t(`chat.feedback.reason.${reason}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field
              id={`${id}-notes`}
              label={t("chat.feedback.notes")}
              hint={t("chat.feedback.notes.hint")}
              error={errors.notes}
            >
              <Textarea
                rows={4}
                maxLength={MAX_REPORT_NOTES}
                {...fieldAria(`${id}-notes`, { hint: "set", error: errors.notes })}
                {...feedback.form.register("notes")}
              />
            </Field>
            <FormError error={errors.root} />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {t("chat.cancel")}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={feedback.pending}>
                {t("chat.feedback.report.send")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {feedback.rateError && (
        <span role="alert" className="text-[13px] text-error">
          {t("chat.feedback.failed")}
        </span>
      )}
    </div>
  );
}
