import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import type { ReactNode } from "react";
import { SUSPENSION_REASON_LABELS } from "./customer-labels";
import type { CustomerAccountDetail } from "./users.service";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const when = (iso: string | null | undefined) => (iso ? dateTimeFormat.format(new Date(iso)) : "Never");

/** The account's details. `embedded`: inside a recovery review, read-only, with smaller headings. */
export function AccountDetail({ account, suspensionAction, embedded = false }: { account: CustomerAccountDetail; suspensionAction?: (suspended: boolean) => ReactNode; embedded?: boolean }) {
  const active = account.suspensions[0] && !account.suspensions[0].liftedAt ? account.suspensions[0] : null;
  const deletion = account.deletions.find((d) => d.status === "scheduled");
  const Heading = embedded ? "h3" : "h2";

  return (
    <section className="space-y-8">
      {!embedded && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-3xl font-semibold">{account.workspaces.map((w) => w.name).join(", ") || "Customer account"}</h1>
            <p className="text-sm text-muted-foreground">
              {`Created ${dateFormat.format(new Date(account.createdAt))}`}
            </p>
          </div>
          {suspensionAction?.(active !== null)}
        </div>
      )}

      {active && (
        <Alert variant="destructive">
          <AlertTitle>{`Suspended: ${SUSPENSION_REASON_LABELS[active.reason]}`}</AlertTitle>
          <AlertDescription>
            {`Since ${when(active.suspendedAt)}, by ${active.suspendedBy}.`}
            {active.message && <span className="block">{`Message to the customer: "${active.message}"`}</span>}
          </AlertDescription>
        </Alert>
      )}
      {deletion && (
        <Alert>
          <AlertTitle>Deletion scheduled</AlertTitle>
          <AlertDescription>{`Requested ${when(deletion.requestedAt)}; deleted on ${when(deletion.dueAt)} unless the owner cancels.`}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-3">
        <Heading className="text-lg font-semibold">Members</Heading>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Last sign-in</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {account.members.map((member) => (
              <TableRow key={member.userId}>
                <TableRowHeader>
                  <span className="block font-semibold">{member.name}</span>
                  <bdi dir="ltr" className="block text-sm text-muted-foreground">
                    {member.email}
                  </bdi>
                  {member.phone && (
                    <bdi dir="ltr" className="block text-sm text-muted-foreground">
                      {member.phone}
                    </bdi>
                  )}
                  {member.emailSuppressed && (
                    <Badge variant="warn" className="mt-1">
                      Emails stopped
                    </Badge>
                  )}
                </TableRowHeader>
                <TableCell className="capitalize">{member.role}</TableCell>
                <TableCell>{dateFormat.format(new Date(member.joinedAt))}</TableCell>
                <TableCell>{when(member.lastSignInAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <Heading className="text-lg font-semibold">Workspaces</Heading>
          <ul className="space-y-1 text-sm">
            {account.workspaces.map((workspace) => (
              <li key={workspace.id}>{`${workspace.name} · created ${dateFormat.format(new Date(workspace.createdAt))}`}</li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <Heading className="text-lg font-semibold">Open invites</Heading>
          {account.openInvites.length === 0 ? (
            <p className="text-sm text-muted-foreground">None.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {account.openInvites.map((invite) => (
                <li key={invite.email}>
                  <bdi dir="ltr">{invite.email}</bdi>
                  {` · sent ${dateFormat.format(new Date(invite.createdAt))}`}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <Heading className="text-lg font-semibold">Recent activity</Heading>
        {account.recentActivity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recorded activity.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {account.recentActivity.map((event) => (
                <TableRow key={event.id}>
                  <TableCell>{when(event.occurredAt)}</TableCell>
                  <TableRowHeader>
                    <code className="text-sm">{event.action}</code>
                  </TableRowHeader>
                  <TableCell className="capitalize">{event.actorType}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {!embedded && account.suspensions.length > 0 && (
        <div className="space-y-3">
          <Heading className="text-lg font-semibold">Suspension history</Heading>
          <ul className="space-y-1 text-sm">
            {account.suspensions.map((s) => (
              <li key={s.suspendedAt}>
                {`${SUSPENSION_REASON_LABELS[s.reason]}: ${when(s.suspendedAt)} by ${s.suspendedBy}`}
                {s.liftedAt ? `, lifted ${when(s.liftedAt)} by ${s.liftedBy ?? "staff"}` : ", active"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
