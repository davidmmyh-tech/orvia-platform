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
} from "@orvistra/ui/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errorText } from "@/lib/error-text";
import {
  giveTemplateGrant,
  revokeTemplateGrant,
  templateGrantsQuery,
  type TemplateGrants,
} from "../../shared/designs.service";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

/**
 * An account's private templates on its admin page (sites/custom-designs.md): those released for its
 * requests and those granted by hand, each with how many of its stores use it; granting one and
 * taking one back with a reason. Both are audited. Staff admins only. UI only.
 */
export function AccountGrantsSection({ accountId }: { accountId: string }) {
  const queryClient = useQueryClient();
  const grants = useQuery(templateGrantsQuery(accountId));
  const [picked, setPicked] = useState("");
  const [revoking, setRevoking] = useState<string | null>(null);
  const keep = (data: TemplateGrants) =>
    queryClient.setQueryData(templateGrantsQuery(accountId).queryKey, data);
  const give = useMutation({
    mutationFn: (key: string) => giveTemplateGrant(accountId, key),
    onSuccess: (data) => (keep(data), setPicked("")),
  });
  const data = grants.data;
  const grantable = data
    ? data.privateTemplates.filter((key) => !data.grants.some((g) => g.templateKey === key))
    : [];

  return (
    <section aria-labelledby="account-grants" className="space-y-4">
      <h2 id="account-grants" className="text-lg font-semibold">
        Private templates
      </h2>
      {grants.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The templates could not be read. {errorText(grants.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void grants.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {data && data.grants.length === 0 && (
        <p className="text-sm text-muted-foreground">
          None. A design released for one of its requests appears here, or grant one by hand below.
        </p>
      )}
      {(grants.isPending || (data && data.grants.length > 0)) && (
        <Table aria-busy={grants.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Template</TableHead>
              <TableHead>Given</TableHead>
              <TableHead>Stores using it</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grants.isPending && <TableLoadingRows columns={4} />}
            {data?.grants.map((grant) => (
              <TableRow key={grant.templateKey}>
                <TableRowHeader>
                  <bdi dir="ltr">{grant.templateKey}</bdi>
                </TableRowHeader>
                <TableCell>
                  {dateFormat.format(new Date(grant.grantedAt))}
                  <span className="block text-sm text-muted-foreground">
                    {grant.requestId ? "For a design request" : "By hand"}
                  </span>
                </TableCell>
                <TableCell className="tabular-nums">
                  {grant.storesUsing.toLocaleString("en")}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRevoking(grant.templateKey)}
                    >
                      Take back
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {data && grantable.length > 0 && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (picked) give.mutate(picked);
          }}
        >
          <Field id="grant-template" label="Grant a private template">
            <Select value={picked} onValueChange={setPicked}>
              <SelectTrigger id="grant-template" className="w-64">
                <SelectValue placeholder="Choose a template" />
              </SelectTrigger>
              <SelectContent>
                {grantable.map((key) => (
                  <SelectItem key={key} value={key}>
                    {key}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Button type="submit" variant="outline" loading={give.isPending} disabled={!picked}>
            Grant
          </Button>
        </form>
      )}
      {give.isError && (
        <Alert variant="destructive">
          <AlertDescription>Not granted. {errorText(give.error)}</AlertDescription>
        </Alert>
      )}
      {revoking && (
        <RevokeGrantDialog
          accountId={accountId}
          templateKey={revoking}
          storesUsing={data?.grants.find((g) => g.templateKey === revoking)?.storesUsing ?? 0}
          onDone={keep}
          onClose={() => setRevoking(null)}
        />
      )}
    </section>
  );
}

function RevokeGrantDialog({
  accountId,
  templateKey,
  storesUsing,
  onDone,
  onClose,
}: {
  accountId: string;
  templateKey: string;
  storesUsing: number;
  onDone: (data: TemplateGrants) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const short = reason.trim().length < 3;
  const revoke = useMutation({
    mutationFn: () => revokeTemplateGrant(accountId, templateKey, reason.trim()),
    onSuccess: (data) => {
      onDone(data);
      onClose();
    },
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !revoke.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Take back {templateKey}?</DialogTitle>
          <DialogDescription>
            The account can no longer choose it.{" "}
            {storesUsing > 0
              ? `${storesUsing.toLocaleString("en")} of its stores use it: they keep it until they choose another.`
              : "None of its stores uses it."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setTried(true);
            if (!short) revoke.mutate();
          }}
          noValidate
        >
          <Field
            id="revoke-reason"
            label="Reason"
            hint="For staff and the audit log."
            error={tried && short ? { message: "Write at least 3 characters." } : undefined}
          >
            <Textarea
              id="revoke-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {revoke.isError && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(revoke.error)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={revoke.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={revoke.isPending}>
              Take back
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
