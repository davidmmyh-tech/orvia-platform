import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useState } from "react";
import { errorText } from "@/lib/error-text";
import type { ConnectedDomain, OwnDomain } from "../../shared/sites.service";
import { DOMAIN_LABELS, DOMAIN_PROBLEMS, DOMAIN_TONE } from "../../shared/store-labels";
import { useStoreDomain } from "./use-store-domain";

const REASON_HINT = "For the audit record.";
const DOMAIN_HINT = "A bare domain means its www. The owner still adds the records at their domain company.";

/** Why none can be connected for this store now, or null. */
function closedBecause(own: OwnDomain): string | null {
  if (own.domain) return null;
  if (!own.open) return "Own domains are off: the flag, or no routing service on this server.";
  return own.included ? null : "The account's plan does not include an own domain.";
}

/**
 * A store's own domain, for staff (sites/own-domains.md): where it stands and its records,
 * connecting one for the owner, and taking it away. UI only; see useStoreDomain.
 */
export function StoreDomainDialog({ storeId, slug }: { storeId: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const { own, connected, form, submit, pending, check, close } = useStoreDomain(storeId, open);
  const { errors } = form.formState;
  const id = `domain-${storeId}`;
  const closed = own.data ? closedBecause(own.data) : null;
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Domain: ${slug}`}>
          Domain
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`Own domain of ${slug}`}</DialogTitle>
          <DialogDescription>What the owner sees on their website page. Taking a domain away puts the store back at its Orvistra address at once.</DialogDescription>
        </DialogHeader>
        {own.isError ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>The domain could not be read. {errorText(own.error)}</span>
              <Button variant="outline" size="sm" onClick={() => void own.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : !own.data ? (
          <div className="grid min-h-48 place-items-center">
            <Loader />
          </div>
        ) : closed ? (
          <p>{closed}</p>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            {connected ? (
              <Standing domain={connected} />
            ) : (
              <Field id={id} label="Domain" hint={DOMAIN_HINT} error={errors.hostname}>
                <Input {...fieldAria(id, { hint: DOMAIN_HINT, error: errors.hostname })} dir="ltr" autoComplete="off" {...form.register("hostname")} />
              </Field>
            )}
            {check.error != null && (
              <Alert variant="destructive">
                <AlertDescription>{errorText(check.error)}</AlertDescription>
              </Alert>
            )}
            <Field id={`${id}-reason`} label={connected ? "Reason to take it away" : "Reason"} hint={REASON_HINT} error={errors.reason}>
              <Textarea {...fieldAria(`${id}-reason`, { hint: REASON_HINT, error: errors.reason })} {...form.register("reason")} />
            </Field>
            <FormError error={errors.root} />
            <DialogFooter>
              {connected && (
                <Button type="button" variant="outline" loading={check.isPending} onClick={() => check.mutate()}>
                  Check now
                </Button>
              )}
              <Button type="submit" variant={connected ? "destructive" : "default"} loading={pending}>
                {connected ? "Take the domain away" : "Connect"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Standing({ domain }: { domain: ConnectedDomain }) {
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        <bdi dir="ltr">{domain.hostname}</bdi>
        <Badge variant={DOMAIN_TONE[domain.status]}>{DOMAIN_LABELS[domain.status]}</Badge>
      </p>
      {domain.problem && <p className="text-sm">{DOMAIN_PROBLEMS[domain.problem]}</p>}
      {domain.status === "live" && !domain.inUse && <p className="text-sm">The plan no longer includes it, so visitors are sent to the Orvistra address.</p>}
      <ul className="space-y-2 text-sm">
        {domain.records.map((record) => (
          <li key={record.purpose} className="rounded-lg border border-border p-3">
            <span className="font-semibold">{record.type}</span> <span className="text-muted-foreground">{record.found ? "found" : "not seen"}</span>
            <bdi dir="ltr" className="block font-mono break-all">
              {record.name}
            </bdi>
            <bdi dir="ltr" className="block font-mono break-all">
              {record.value}
            </bdi>
          </li>
        ))}
      </ul>
    </div>
  );
}
