import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { errorText } from "@/lib/error-text";
import { alertText, alertTone } from "../../shared/alert-text";
import { useAlertBanner } from "./use-alert-banner";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/** Staff alerts above every admin page, until an admin dismisses them. UI only (see useAlertBanner). */
export function AlertBanner() {
  const { alerts, dismiss, error } = useAlertBanner();
  if (alerts.length === 0 && error == null) return null;

  return (
    <section aria-label="Alerts" className="mb-6 space-y-2">
      {error != null && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(error)}</AlertDescription>
        </Alert>
      )}
      {alerts.map((alert) => (
        <Alert key={alert.id} variant={alertTone(alert)}>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
            <span>
              <span className="font-semibold">{alertText(alert)}</span>{" "}
              <span>{`${dateTime.format(new Date(alert.raisedAt))}${alert.emailed ? ", emailed" : ""}`}</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => dismiss(alert.id)} aria-label={`Dismiss: ${alertText(alert)}`}>
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      ))}
    </section>
  );
}
