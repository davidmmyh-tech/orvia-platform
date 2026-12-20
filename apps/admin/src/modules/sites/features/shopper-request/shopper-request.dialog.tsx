import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { useState } from "react";
import { errorText } from "@/lib/error-text";
import { useShopperRequest } from "./use-shopper-request";

const day = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

/**
 * A shopper's request about their data in one store, answered by staff (shopper-accounts.md):
 * find their account by the email they gave, download what is kept to send them, or delete it.
 * Their orders stay with the store either way. UI only; see useShopperRequest.
 */
export function ShopperRequestDialog({ storeId, slug }: { storeId: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { form, submit, finding, shopper, notFound, download, remove, close } = useShopperRequest(storeId, slug);
  const { errors } = form.formState;
  const id = `shopper-email-${storeId}`;
  const busy = finding || download.isPending || remove.isPending;

  const onOpenChange = (next: boolean) => {
    if (!next && busy) return;
    setOpen(next);
    if (!next) {
      setConfirming(false);
      close();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Shopper request: ${slug}`}>
          Shopper request
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>A shopper's request in {slug}</DialogTitle>
          <DialogDescription>Find the shopper's account by the email they gave, then send them what the store keeps or delete the account. Both are audited.</DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit} noValidate>
          <TextField id={id} label="Shopper's email" type="email" dir="ltr" autoComplete="off" error={errors.email} {...form.register("email")} />
          <FormError error={errors.root} />
          <Button type="submit" variant="outline" loading={finding}>
            Find
          </Button>
        </form>

        {notFound && <p role="status">No account with that email in this store.</p>}

        {remove.isSuccess ? (
          <p role="status">The account is deleted. Its orders stay with the store, as they were placed.</p>
        ) : shopper ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Email</dt>
              <dd>
                <bdi dir="ltr">{shopper.email}</bdi>
              </dd>
              <dt className="text-muted-foreground">Account since</dt>
              <dd>{day.format(new Date(shopper.createdAt))}</dd>
              <dt className="text-muted-foreground">Last signed in</dt>
              <dd>{day.format(new Date(shopper.lastSignedInAt))}</dd>
              <dt className="text-muted-foreground">Saved addresses</dt>
              <dd className="tabular-nums">{shopper.addresses}</dd>
              <dt className="text-muted-foreground">Orders with this email</dt>
              <dd className="tabular-nums">{shopper.orders}</dd>
            </dl>
            {download.isError && <p role="alert">{errorText(download.error)}</p>}
            {download.isSuccess && <p role="status">Downloaded. Send the file to the shopper.</p>}
            {remove.isError && <p role="alert">{errorText(remove.error)}</p>}
            {confirming ? (
              <div className="space-y-3">
                <p>Delete this account? It, its saved addresses and its sessions go at once. Its orders stay with the store.</p>
                <DialogFooter>
                  <Button type="button" variant="outline" disabled={remove.isPending} onClick={() => setConfirming(false)}>
                    Keep it
                  </Button>
                  <Button type="button" variant="destructive" loading={remove.isPending} onClick={() => remove.mutate()}>
                    Delete account
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <DialogFooter>
                <Button type="button" variant="outline" loading={download.isPending} onClick={() => download.mutate()}>
                  Download data
                </Button>
                <Button type="button" variant="destructive" onClick={() => setConfirming(true)}>
                  Delete account…
                </Button>
              </DialogFooter>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
