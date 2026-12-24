import { CURRENCY, formatMoney } from "@orvistra/content";
import { Field } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { errorText } from "@/lib/error-text";
import { amountText, parseAmount } from "@/modules/packages";
import {
  acceptDesign,
  declineDesign,
  designSettingsQuery,
  designsKey,
  releaseDesign,
  reviewDesign,
  type StaffDesignRequest,
} from "../../shared/designs.service";

/** Mirrors the API's REASON_MIN and REASON_MAX (design-rules.ts). */
const REASON_MIN = 3;
const REASON_MAX = 500;
const reasonError = (reason: string) =>
  reason.trim().length < REASON_MIN ? `Write at least ${REASON_MIN} characters.` : undefined;

/** An action on a request: what it changes is read again, the request and the lists. */
function useDesignAction<T>(
  action: (input: T) => Promise<StaffDesignRequest>,
  onDone?: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: designsKey });
      onDone?.();
    },
  });
}

export function ReviewDesignButton({ requestId }: { requestId: string }) {
  const review = useDesignAction(() => reviewDesign(requestId));
  return (
    <>
      <Button variant="outline" loading={review.isPending} onClick={() => review.mutate(undefined)}>
        Take into review
      </Button>
      {review.isError && (
        <p role="alert" className="basis-full text-[13px] font-semibold text-error">
          Not taken into review. {errorText(review.error)}
        </p>
      )}
    </>
  );
}

function ActionDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  error,
  children,
  submit,
  submitLabel,
  pending,
  variant = "default",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  title: string;
  description: string;
  error: unknown;
  children: ReactNode;
  submit: () => void;
  submitLabel: string;
  pending: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          noValidate
        >
          {children}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{errorText(error)}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant={variant} loading={pending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Accepting: with a free design left it goes to work and nothing is charged; otherwise the merchant
 * has 7 days to pay the default price or the one typed, which needs a reason (never shown to them).
 */
export function AcceptDesignDialog({ request }: { request: StaffDesignRequest }) {
  const [open, setOpen] = useState(false);
  const settings = useQuery({ ...designSettingsQuery, enabled: open });
  const fallback = settings.data?.price ?? null;
  const [price, setPrice] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const typed = price ?? (fallback === null ? "" : amountText(fallback));
  const amount = typed.trim() === "" ? null : parseAmount(typed);
  const other = amount !== null && amount !== fallback;
  const free = request.freeDesignsLeft > 0;
  const priceError =
    !free && (amount === null || amount < 1) ? "Type the price, like 5000 or 4999.50." : undefined;
  const whyError = other && !free ? reasonError(reason) : undefined;
  const accept = useDesignAction(
    () => acceptDesign(request.id, other ? { price: amount!, reason: reason.trim() } : {}),
    () => setOpen(false),
  );

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setPrice(null);
          setReason("");
          setTried(false);
          accept.reset();
        }
      }}
      trigger={<Button>Accept</Button>}
      title="Accept the request?"
      description={
        free
          ? "The account has a free design: it pays for this one, nothing is charged, and work starts now. The owner is emailed."
          : "The owner is emailed the price and has 7 days to pay; work starts once they pay."
      }
      error={accept.error}
      pending={accept.isPending}
      submitLabel="Accept"
      submit={() => {
        setTried(true);
        if (!priceError && !whyError) accept.mutate(undefined);
      }}
    >
      {!free && (
        <>
          <Field
            id="accept-price"
            label={`Price in ${CURRENCY}`}
            hint={
              fallback === null
                ? "There is no default price: type one."
                : `The default is ${formatMoney(fallback, CURRENCY, "en")}.`
            }
            error={tried && priceError ? { message: priceError } : undefined}
          >
            <Input
              id="accept-price"
              inputMode="decimal"
              dir="ltr"
              className="max-w-48"
              value={typed}
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          {other && (
            <Field
              id="accept-reason"
              label="Why this price"
              hint="For staff and the audit log; the merchant never sees it."
              error={tried && whyError ? { message: whyError } : undefined}
            >
              <Textarea
                id="accept-reason"
                rows={3}
                maxLength={REASON_MAX}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          )}
        </>
      )}
    </ActionDialog>
  );
}

/** Declining before it is accepted: the reason is shown to the merchant as written, and emailed. */
export function DeclineDesignDialog({ requestId }: { requestId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const error = reasonError(reason);
  const decline = useDesignAction(
    () => declineDesign(requestId, reason.trim()),
    () => setOpen(false),
  );
  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setReason("");
          setTried(false);
          decline.reset();
        }
      }}
      trigger={<Button variant="outline">Decline</Button>}
      title="Decline the request?"
      description="The merchant reads your reason as written, in the dashboard and by email. Write it to them, kindly. A free design it would have used stays theirs."
      error={decline.error}
      pending={decline.isPending}
      variant="destructive"
      submitLabel="Decline"
      submit={() => {
        setTried(true);
        if (!error) decline.mutate(undefined);
      }}
    >
      <Field
        id="decline-reason"
        label="Reason for the merchant"
        error={tried && error ? { message: error } : undefined}
      >
        <Textarea
          id="decline-reason"
          rows={4}
          maxLength={REASON_MAX}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
    </ActionDialog>
  );
}

/**
 * Releasing: the private template made for the request is granted to the account, and the request
 * is ready (first, or after the changes). Only templates marked private in this release are offered.
 */
export function ReleaseDesignDialog({ request }: { request: StaffDesignRequest }) {
  const [open, setOpen] = useState(false);
  const settings = useQuery({ ...designSettingsQuery, enabled: open });
  const [templateKey, setTemplateKey] = useState(request.templateKey ?? "");
  const [tried, setTried] = useState(false);
  const release = useDesignAction(
    () => releaseDesign(request.id, templateKey),
    () => setOpen(false),
  );
  const templates = settings.data?.privateTemplates ?? [];
  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setTried(false);
          release.reset();
        }
      }}
      trigger={
        <Button>
          {request.status === "changes_requested" ? "Release the changes" : "Release the design"}
        </Button>
      }
      title="Release the design?"
      description="The account's stores may then choose the template, and the owner is emailed that it is ready."
      error={release.error ?? (settings.isError ? settings.error : null)}
      pending={release.isPending}
      submitLabel="Release"
      submit={() => {
        setTried(true);
        if (templateKey) release.mutate(undefined);
      }}
    >
      <Field
        id="release-template"
        label="Private template"
        hint={
          settings.isSuccess && templates.length === 0
            ? "No private template is in this release yet. Ship it first, then release it here."
            : undefined
        }
        error={tried && !templateKey ? { message: "Choose the template made for it." } : undefined}
      >
        <Select
          value={templateKey}
          onValueChange={setTemplateKey}
          disabled={templates.length === 0}
        >
          <SelectTrigger id="release-template" className="w-full">
            <SelectValue placeholder={settings.isPending ? "Loading…" : "Choose a template"} />
          </SelectTrigger>
          <SelectContent>
            {templates.map((key) => (
              <SelectItem key={key} value={key}>
                {key}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </ActionDialog>
  );
}
