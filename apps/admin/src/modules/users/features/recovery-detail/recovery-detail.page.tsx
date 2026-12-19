import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { recoveryRequestQuery } from "../../shared/customers-queries";
import { RECOVERY_QUESTION_LABELS, RECOVERY_STATUS_LABELS, RECOVERY_STATUS_TONE, REJECTION_LABELS } from "../../shared/customer-labels";
import type { RecoveryRequest } from "../../shared/users.service";
import { AccountDetail } from "../../shared/account-detail";

type Props = {
  requestId: string;
  /** The admin's actions for the request's state; omitted for editors (read only). */
  actions?: (request: RecoveryRequest) => ReactNode;
};

const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const when = (iso: string | null) => (iso ? dateTimeFormat.format(new Date(iso)) : "");

/** One request: the answers as written, beside the linked account's details. */
export function RecoveryDetailPage({ requestId, actions }: Props) {
  const request = useQuery(recoveryRequestQuery(requestId));

  if (request.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(request.error)}</AlertDescription>
      </Alert>
    );
  }
  if (!request.data) {
    return (
      <Table aria-busy>
        <TableBody>
          <TableLoadingRows columns={2} />
        </TableBody>
      </Table>
    );
  }
  const r = request.data;

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">{`Recovery request from ${r.name}`}</h1>
          <p className="text-sm text-muted-foreground">
            {"New email "}
            <bdi dir="ltr">{r.newEmail}</bdi>
            {" · old email "}
            {r.oldEmail ? <bdi dir="ltr">{r.oldEmail}</bdi> : "not remembered"}
            {` · asked ${when(r.requestedAt)}`}
          </p>
          <Badge variant={RECOVERY_STATUS_TONE[r.status]}>{RECOVERY_STATUS_LABELS[r.status]}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">{actions?.(r)}</div>
      </div>

      <StatusNote request={r} />

      <div className="grid gap-8 xl:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Answers</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Question</TableHead>
                <TableHead>Answer</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.answers.map(({ question, answer }) => (
                <TableRow key={question}>
                  <TableRowHeader className="align-top">{RECOVERY_QUESTION_LABELS[question] ?? question}</TableRowHeader>
                  <TableCell className="whitespace-pre-wrap">{answer ?? <span className="text-muted-foreground">Doesn't remember</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Linked account</h2>
          {r.account ? <AccountDetail account={r.account} embedded /> : <p className="text-sm text-muted-foreground">Not linked to an account yet.</p>}
        </div>
      </div>
    </section>
  );
}

function StatusNote({ request: r }: { request: RecoveryRequest }) {
  if (r.status === "linked") {
    const opens = r.approvableAt && new Date(r.approvableAt) > new Date() ? `Approval opens ${when(r.approvableAt)}.` : "It can be approved now.";
    return (
      <Alert>
        <AlertTitle>{r.linkedAutomatically ? "Linked by its old email" : `Linked by ${r.linkedBy ?? "staff"}`}</AlertTitle>
        <AlertDescription>{`${when(r.linkedAt)}. ${opens} ${r.linkedThisWeek} of 3 links to this account this week.`}</AlertDescription>
      </Alert>
    );
  }
  if (r.status === "approved" || r.status === "rejected") {
    return (
      <Alert variant={r.status === "rejected" ? "destructive" : "default"}>
        <AlertTitle>{`${r.status === "approved" ? "Approved" : `Rejected: ${r.rejection ? REJECTION_LABELS[r.rejection] : ""}`} by ${r.decidedBy ?? "staff"}, ${when(r.decidedAt)}`}</AlertTitle>
        {r.staffNote && <AlertDescription className="whitespace-pre-wrap">{r.staffNote}</AlertDescription>}
      </Alert>
    );
  }
  return null;
}
