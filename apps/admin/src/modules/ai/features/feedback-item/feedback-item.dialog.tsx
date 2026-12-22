import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { type ReactNode, useState } from "react";
import { errorText } from "@/lib/error-text";
import { KIND, RATING, REASON, STATUS, when } from "../../shared/feedback-labels";
import { MAX_STAFF_NOTE } from "./feedback-item.schema";
import { useFeedbackItem } from "./use-feedback-item";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[9rem_1fr] gap-2 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words">{children}</dd>
  </div>
);

/**
 * One feedback item (output-feedback.md): what was rated and why, the review and the internal
 * note. What the person asked is read only on request, and each reading is recorded. UI only.
 */
export function FeedbackItemDialog({ feedbackId, canDelete, onClose }: { feedbackId: string; canDelete: boolean; onClose: () => void }) {
  const page = useFeedbackItem(feedbackId, onClose);
  const [confirming, setConfirming] = useState(false);
  const item = page.item.data;
  const errors = page.form.formState.errors;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Feedback item</DialogTitle>
          <DialogDescription>The customer sees neither the status nor the internal note.</DialogDescription>
        </DialogHeader>
        {page.item.isPending && <p className="text-muted-foreground">Loading</p>}
        {page.item.isError && (
          <Alert variant="destructive">
            <AlertDescription>{errorText(page.item.error)}</AlertDescription>
          </Alert>
        )}
        {item && (
          <div className="space-y-6">
            <dl className="space-y-2">
              <Row label="Given">{`${when(item.createdAt)}, by ${item.givenBy ?? "a deleted person"}`}</Row>
              <Row label="Workspace">{item.workspaceName}</Row>
              <Row label="What">{KIND[item.outputKind]}</Row>
              <Row label="Rating">
                <Badge variant={RATING[item.rating].tone}>{RATING[item.rating].label}</Badge>
              </Row>
              <Row label="Report">{item.reportReason ? REASON[item.reportReason] : "None"}</Row>
              <Row label="Notes">{item.notes ? <span className="whitespace-pre-wrap">{item.notes}</span> : "None"}</Row>
              <Row label="Model">{`${item.model ?? "Unknown"}${item.provider ? ` (${item.provider})` : ""}`}</Row>
              <Row label="Action">{item.role ? `${item.action}, ${item.role}` : item.action}</Row>
              <Row label="Credits used">{item.credits ?? "Unknown"}</Row>
              <Row label="Status">
                <Badge variant={STATUS[item.status].tone}>{STATUS[item.status].label}</Badge>
                {item.reviewedAt && <span className="ms-2 text-muted-foreground">{`${when(item.reviewedAt)}, by ${item.reviewedBy ?? "a removed staff member"}`}</span>}
              </Row>
            </dl>

            <div className="space-y-2">
              <h3 className="font-semibold">The output</h3>
              {item.output ? (
                <p className="max-h-64 overflow-y-auto rounded-md border bg-subtle p-3 text-sm whitespace-pre-wrap" dir="auto">
                  {item.output.content || "Nothing was written."}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">The output was deleted. The feedback stays.</p>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold">What was asked</h3>
              {!page.request.shown && (
                <>
                  <p className="text-sm text-muted-foreground">This is the business&apos;s own text. Opening it is recorded in the audit log.</p>
                  <Button variant="outline" size="sm" disabled={page.request.pending} onClick={page.request.show}>
                    Show request
                  </Button>
                </>
              )}
              {page.request.shown &&
                (page.request.text ? (
                  <p className="max-h-64 overflow-y-auto rounded-md border bg-subtle p-3 text-sm whitespace-pre-wrap" dir="auto">
                    {page.request.text}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">The request was deleted.</p>
                ))}
              {page.request.error != null && (
                <Alert variant="destructive">
                  <AlertDescription>{errorText(page.request.error)}</AlertDescription>
                </Alert>
              )}
            </div>

            <form onSubmit={page.review.submit} noValidate className="space-y-3">
              <Field id="feedback-staff-note" label="Internal note" hint="For staff only. Optional." error={errors.staffNote}>
                <Textarea rows={3} maxLength={MAX_STAFF_NOTE} {...fieldAria("feedback-staff-note", { hint: "set", error: errors.staffNote })} {...page.form.register("staffNote")} />
              </Field>
              <FormError error={errors.root} />
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={page.review.pending}>
                  {item.status === "reviewed" ? "Save note" : "Mark reviewed"}
                </Button>
                {page.review.saved && (
                  <span role="status" className="text-sm text-muted-foreground">
                    Saved.
                  </span>
                )}
              </div>
            </form>
          </div>
        )}
        <DialogFooter className="sm:justify-between">
          {canDelete && item ? (
            confirming ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">Delete this item for good?</span>
                <Button variant="destructive" size="sm" disabled={page.remove.pending} onClick={page.remove.run}>
                  Delete
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirming(false)}>
                  Keep
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setConfirming(true)}>
                Delete item
              </Button>
            )
          ) : (
            <span />
          )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
        {page.remove.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{errorText(page.remove.error)}</AlertDescription>
          </Alert>
        )}
      </DialogContent>
    </Dialog>
  );
}
