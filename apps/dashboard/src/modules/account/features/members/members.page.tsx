import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import {
  Table,
  TableActions,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { invitesQuery, membersQuery } from "../../shared/account-queries";
import { type Invite, type Member, manages } from "../../shared/account.service";

const roleBadge = { owner: "chip", admin: "info", member: "outline" } as const;

type Props = {
  accountId: string;
  /** The signed-in user's email, to mark their own row. */
  myEmail: string;
  /** The invite button and dialog. */
  invite: ReactNode;
  /** Actions for a row other than the owner's; the route leaves out what the viewer's role cannot do. */
  memberActions: (member: Member) => ReactNode;
  /** Actions for an invite row. */
  inviteActions: (invite: Invite) => ReactNode;
};

/** Members, then invites waiting. The owner and admins (the route and the API check). */
export function MembersPage({ accountId, myEmail, invite, memberActions, inviteActions }: Props) {
  const { t, locale } = useT();
  const members = useQuery(membersQuery(accountId));
  const invites = useQuery(invitesQuery(accountId));
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const error = members.error ?? invites.error;

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">{t("account.members.title")}</h1>
          <p className="max-w-prose text-sm text-muted-foreground">
            {t("account.members.description")}
          </p>
        </div>
        {invite}
      </div>

      {error != null && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={members.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("account.members.column.person")}</TableHead>
            <TableHead>{t("account.members.column.role")}</TableHead>
            <TableHead>{t("account.members.column.workspaces")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("account.members.column.actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.isPending && <TableLoadingRows columns={4} />}
          {members.data?.map((member) => (
            <TableRow key={member.id}>
              <TableRowHeader>
                <span className="block font-semibold">
                  {member.name}
                  {member.email === myEmail && (
                    <span className="ms-2 text-sm font-normal text-muted-foreground">
                      ({t("account.members.you")})
                    </span>
                  )}
                </span>
                <span className="block text-sm text-muted-foreground">
                  <bdi dir="ltr">{member.email}</bdi>
                </span>
              </TableRowHeader>
              <TableCell>
                <Badge variant={roleBadge[member.role]}>{t(`account.role.${member.role}`)}</Badge>
              </TableCell>
              <TableCell>
                {manages(member.role)
                  ? t("account.members.allWorkspaces")
                  : member.workspaces.map((w) => w.name).join(locale === "ar" ? "، " : ", ")}
              </TableCell>
              <TableCell>
                {member.role !== "owner" && <TableActions>{memberActions(member)}</TableActions>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="space-y-3">
        <h2 className="font-display text-xl font-semibold">{t("account.invites.title")}</h2>
        <Table aria-busy={invites.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("account.members.column.person")}</TableHead>
              <TableHead>{t("account.members.column.workspaces")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("account.members.column.actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invites.isPending && <TableLoadingRows columns={3} rows={1} />}
            {invites.data?.length === 0 && (
              <TableEmpty colSpan={3} title={t("account.invites.empty")} />
            )}
            {invites.data?.map((row) => (
              <TableRow key={row.id}>
                <TableRowHeader>
                  <span className="block font-semibold">
                    <bdi dir="ltr">{row.email}</bdi>
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {row.invitedByName &&
                      `${t("account.invites.by", { name: row.invitedByName })} · `}
                    {t("account.invites.until", {
                      date: dateFormat.format(new Date(row.expiresAt)),
                    })}
                  </span>
                </TableRowHeader>
                <TableCell>
                  {row.workspaces.map((w) => w.name).join(locale === "ar" ? "، " : ", ")}
                </TableCell>
                <TableCell>{inviteActions(row)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
