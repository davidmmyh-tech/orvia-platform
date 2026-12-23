import { Loader } from "@orvistra/ui/app/loader";
import { WeekHours } from "@orvistra/ui/app/week-hours";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ReactNode } from "react";
import { errorText } from "@/lib/error-text";
import { useSupportHours } from "./use-support-hours";

/**
 * Support's hours (support-chat.md), in Cairo's time: outside them the dashboard's Help panel says
 * when answers come and still takes the message. Staff admins change them; support staff read them.
 * UI only; see useSupportHours.
 */
export function SupportHoursPage({ canEdit, backLink }: { canEdit: boolean; backLink: ReactNode }) {
  const h = useSupportHours();

  return (
    <section className="max-w-2xl space-y-6">
      {backLink}
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Support hours</h1>
        <p className="text-sm text-muted-foreground">In Cairo time, up to two spans a day. Outside them, merchants are told when answers come; their messages still arrive.</p>
        {!canEdit && <p className="text-sm text-muted-foreground">Only staff admins change these.</p>}
      </div>

      {h.hours.isPending ? (
        <div className="flex min-h-96 items-center justify-center">
          <Loader />
        </div>
      ) : h.hours.isError || !h.days ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The hours could not be read. {errorText(h.hours.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void h.hours.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-4">
          <WeekHours days={h.days} editing={h.editing} problem={h.problem} canEdit={canEdit} disabled={h.saving} onEdit={h.edit} onChange={h.change} onDone={h.done} onCancel={h.cancel} />
          {canEdit && (
            <div className="flex flex-wrap items-center gap-3">
              <Button loading={h.saving} disabled={h.editing !== null || !h.changed} onClick={h.save}>
                Save hours
              </Button>
              {/* Kept for the outcome, so it appearing moves nothing. */}
              <p role="status" className="text-sm">
                {h.saveError ? <span className="font-semibold text-error">The hours were not saved. {errorText(h.saveError)}</span> : h.saved ? "Saved." : ""}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
