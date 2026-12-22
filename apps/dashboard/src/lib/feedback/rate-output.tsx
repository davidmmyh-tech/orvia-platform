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
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import type { OutputFeedback, OutputKind } from "./feedback.service";
import { MAX_REPORT_NOTES, REPORT_REASONS } from "./rate-output.schema";
import { useRateOutput } from "./use-rate-output";

/**
 * Under anything the team wrote or made: rate it in one tap, or report it with a reason
 * (output-feedback.md). The person's own rating stays marked. `given`: the rating the screen
 * already holds, when it has it. UI only; see useRateOutput.
 */
export function RateOutput(props: RateOutputProps) {
  // Staff's switch `ai_feedback`: off, nothing is offered.
  return useFlag("ai_feedback") ? <Rating {...props} /> : null;
}

interface RateOutputProps {
  workspaceId: string;
  kind: OutputKind;
  outputId: string;
  given?: OutputFeedback | null;
  onSaved?: (feedback: OutputFeedback) => void;
  className?: string;
}

function Rating({ workspaceId, kind, outputId, given, onSaved, className }: RateOutputProps) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const feedback = useRateOutput(workspaceId, kind, outputId, given, onSaved, () => setOpen(false));
  const errors = feedback.form.formState.errors;
  const id = `report-${outputId}`;
  return (
    <div className={cn("flex items-center gap-0.5", className)}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t(`feedback.good.${kind}`)}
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
        aria-label={t(`feedback.notGood.${kind}`)}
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
            {feedback.reported ? t("feedback.reported") : t("feedback.report")}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <form onSubmit={feedback.submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t(`feedback.report.title.${kind}`)}</DialogTitle>
              <DialogDescription>{t("feedback.report.body")}</DialogDescription>
            </DialogHeader>
            <Field id={`${id}-reason`} label={t("feedback.reason")} error={errors.reason}>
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
                      <SelectValue placeholder={t("feedback.reason.choose")} />
                    </SelectTrigger>
                    <SelectContent>
                      {REPORT_REASONS.map((reason) => (
                        <SelectItem key={reason} value={reason}>
                          {t(`feedback.reason.${reason}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field
              id={`${id}-notes`}
              label={t("feedback.notes")}
              hint={t("feedback.notes.hint")}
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
                  {t("feedback.cancel")}
                </Button>
              </DialogClose>
              <Button type="submit" disabled={feedback.pending}>
                {t("feedback.report.send")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {feedback.rateError && (
        <span role="alert" className="text-[13px] text-error">
          {t("feedback.failed")}
        </span>
      )}
    </div>
  );
}
