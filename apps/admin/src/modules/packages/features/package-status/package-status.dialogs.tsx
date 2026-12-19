/**
 * The dialogs that publish, hide, delete and restore a package, and what a refusal says
 * (packages-and-prices.md). UI only.
 */
import { errorText } from "@/lib/error-text";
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
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { type ReactNode, useState } from "react";
import { missingLabel } from "../../shared/package-labels";
import type { Package } from "../../shared/packages.service";
import { usePackageStatus } from "./use-package-status";

const NONE = "none";

/** What a refusal says; for package_not_publishable, what is missing too. */
function Refusal({ error }: { error: unknown }) {
  if (error == null) return null;
  const details = (error as { details?: { field: string }[] }).details ?? [];
  const missing =
    (error as { errorCode?: string }).errorCode === "package_not_publishable"
      ? details.map((d) => missingLabel(d.field))
      : [];
  return (
    <Alert variant="destructive">
      <AlertDescription>
        {errorText(error)}
        {missing.length > 0 && <span className="block">{`Missing: ${missing.join(", ")}.`}</span>}
      </AlertDescription>
    </Alert>
  );
}

/** One status change, as the dialog uses it. */
type Action<V> = {
  mutate: (variables: V, options: { onSuccess: () => void }) => void;
  isPending: boolean;
  error: unknown;
  reset: () => void;
};

/** A confirmation dialog around one mutation. Closes when it succeeds; cannot close while waiting. */
function Confirm<V>({
  trigger,
  title,
  description,
  confirm,
  mutation,
  variables,
  primary = false,
  destructive = false,
  children,
}: {
  trigger: string;
  title: string;
  description: string;
  confirm: string;
  mutation: Action<V>;
  variables: V;
  primary?: boolean;
  destructive?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && mutation.isPending) return;
    setOpen(next);
    if (!next) mutation.reset();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant={destructive ? "destructive" : primary ? "default" : "outline"}>
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Refusal error={mutation.error} />
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant={destructive ? "destructive" : "default"}
              loading={mutation.isPending}
              onClick={() => mutation.mutate(variables, { onSuccess: () => setOpen(false) })}
            >
              {confirm}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The actions a package's status allows. UI only; see usePackageStatus. */
export function PackageStatusActions({ pkg, onDeleted }: { pkg: Package; onDeleted: () => void }) {
  const { replacements, publish, archive, restore, remove } = usePackageStatus(pkg, onDeleted);
  const [replacement, setReplacement] = useState(NONE);

  if (pkg.status === "draft") {
    return (
      <>
        <Confirm
          trigger="Delete draft"
          title="Delete this draft?"
          description="It was never published, so nothing refers to it. This can't be undone."
          confirm="Delete"
          mutation={remove}
          variables={undefined}
          destructive
        />
        <Confirm
          trigger="Publish"
          title="Publish this package?"
          description="Customers can subscribe to it, and the landing shows it wherever a pricing card names its key. After this, each save makes a new version."
          confirm="Publish"
          mutation={publish}
          variables={undefined}
          primary
        />
      </>
    );
  }
  if (pkg.status === "archived") {
    return (
      <Confirm
        trigger="Restore"
        title="Restore this package?"
        description="It's active again: on the landing where a card names it, and open to new subscribers."
        confirm="Restore"
        mutation={restore}
        variables={undefined}
      />
    );
  }
  return (
    <Confirm
      trigger="Archive"
      title="Archive this package?"
      description="No new subscribers, and it leaves the landing. Current subscribers keep it until renewal, then move to the replacement, or their subscription ends without one. It is never deleted."
      confirm="Archive"
      mutation={archive}
      variables={replacement === NONE ? null : replacement}
    >
      <div className="space-y-2">
        <Label htmlFor="archive-replacement">Replacement at renewal</Label>
        <Select value={replacement} onValueChange={setReplacement}>
          <SelectTrigger id="archive-replacement" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>None: subscriptions end</SelectItem>
            {replacements.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {`${p.name.en} (${p.key})`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Confirm>
  );
}
