/**
 * The dashboard's account pages: members, workspaces, settings and deletion, under
 * `/accounts/$accountId` (members-and-workspaces.md, Routes). Who may open each is checked here.
 */
import { createRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { FlagGate } from "@/lib/flag-gate";
import { useT } from "@/lib/i18n";
import { LimitGate } from "@/lib/limit-gate";
import { signedInRoute, useMe } from "@/root-route";
import { AccountSettingsPage } from "./features/account-settings/account-settings.page";
import { AddWorkspaceDialog } from "./features/add-workspace/add-workspace.dialog";
import { DeleteAccountDialog } from "./features/delete-account/delete-account.dialog";
import { DeletionPage } from "./features/deletion/deletion.page";
import { DeleteWorkspaceDialog } from "./features/delete-workspace/delete-workspace.dialog";
import { InviteDialog } from "./features/invite/invite.dialog";
import { InviteActions } from "./features/invite-actions/invite-actions";
import { MemberAccessDialog } from "./features/member-access/member-access.dialog";
import { MemberRoleButton } from "./features/member-role/member-role.button";
import { MembersPage } from "./features/members/members.page";
import { RemoveMemberDialog } from "./features/remove-member/remove-member.dialog";
import { RenameWorkspaceDialog } from "./features/rename-workspace/rename-workspace.dialog";
import { WorkspacesPage } from "./features/workspaces/workspaces.page";
import { ExportButton } from "./shared/export-button";

type AccountContext = {
  context: {
    me: { accounts: { id: string; role: string; deletionScheduledFor: string | null }[] };
  };
  params: { accountId: string };
};

/** The account, if the signed-in user has one of `roles` in it; anyone else goes home (members-and-workspaces.md, Routes). */
const accountFor = ({ context, params }: AccountContext, roles: string[]) => {
  const account = context.me.accounts.find(
    (a) => a.id === params.accountId && roles.includes(a.role),
  );
  if (!account) throw redirect({ to: "/" });
  return account;
};

/**
 * Members and workspaces: the owner and admins. While a deletion is scheduled, the owner gets
 * the deletion page and an admin goes home, which lists it (deleting-accounts-and-users.md).
 */
const managersOnly = (args: AccountContext) => {
  const account = accountFor(args, ["owner", "admin"]);
  if (!account.deletionScheduledFor) return;
  if (account.role === "owner")
    throw redirect({
      to: "/accounts/$accountId/deletion",
      params: { accountId: args.params.accountId },
    });
  throw redirect({ to: "/" });
};

/** Account settings (export, delete): the owner only, and the deletion page while one is scheduled. */
const ownerOnly = (args: AccountContext) => {
  if (accountFor(args, ["owner"]).deletionScheduledFor)
    throw redirect({
      to: "/accounts/$accountId/deletion",
      params: { accountId: args.params.accountId },
    });
};

/** The deletion page: the owner, only while a deletion is scheduled, else the account settings. */
const whileDeleting = (args: AccountContext) => {
  if (!accountFor(args, ["owner"]).deletionScheduledFor)
    throw redirect({
      to: "/accounts/$accountId/settings",
      params: { accountId: args.params.accountId },
    });
};

function MembersRoute() {
  const { t } = useT();
  const { accountId } = membersRoute.useParams();
  const me = useMe();
  const account = me.accounts.find((a) => a.id === accountId)!;
  const isOwner = account.role === "owner";
  const workspaces = me.workspaces.filter((w) => w.accountId === accountId);
  return (
    <MembersPage
      accountId={accountId}
      myEmail={me.user.email}
      invite={
        <FlagGate flag="customer_invites" label={t("account.invite.open")}>
          <LimitGate account={account} feature="users">
            <InviteDialog accountId={accountId} workspaces={workspaces} />
          </LimitGate>
        </FlagGate>
      }
      memberActions={(member) => (
        <>
          {member.role === "member" && (
            <MemberAccessDialog accountId={accountId} member={member} workspaces={workspaces} />
          )}
          {isOwner && <MemberRoleButton accountId={accountId} member={member} />}
          {/* Only the owner removes an admin. */}
          {(isOwner || member.role === "member") && (
            <RemoveMemberDialog accountId={accountId} member={member} />
          )}
        </>
      )}
      inviteActions={(invite) => <InviteActions accountId={accountId} invite={invite} />}
    />
  );
}

const membersRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/members",
  beforeLoad: managersOnly,
  component: MembersRoute,
});

function WorkspacesRoute() {
  const { accountId } = workspacesRoute.useParams();
  const { add } = workspacesRoute.useSearch();
  const navigate = useNavigate({ from: workspacesRoute.fullPath });
  const me = useMe();
  const account = me.accounts.find((a) => a.id === accountId)!;
  const workspaces = me.workspaces.filter((w) => w.accountId === accountId);
  return (
    <WorkspacesPage
      workspaces={workspaces}
      add={
        <LimitGate account={account} feature="workspaces">
          <AddWorkspaceDialog
            accountId={accountId}
            open={add === true}
            onOpenChange={(open) =>
              void navigate({ search: { add: open || undefined }, replace: true })
            }
          />
        </LimitGate>
      }
      actions={(workspace) => (
        <>
          <RenameWorkspaceDialog workspace={workspace} />
          {/* The last workspace stays (`last_workspace`): the page says why instead. */}
          {workspaces.length > 1 && <DeleteWorkspaceDialog workspace={workspace} />}
        </>
      )}
    />
  );
}

const workspacesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/workspaces",
  // ?add opens the add dialog: the top bar's "Add workspace" links here.
  validateSearch: (search: Record<string, unknown>): { add?: true } =>
    search.add === true || search.add === "true" ? { add: true } : {},
  beforeLoad: managersOnly,
  component: WorkspacesRoute,
});

function AccountSettingsRoute() {
  const { accountId } = accountSettingsRoute.useParams();
  const router = useRouter();
  return (
    <AccountSettingsPage
      exportButton={<ExportButton accountId={accountId} />}
      deleteAccount={
        <DeleteAccountDialog
          accountId={accountId}
          onScheduled={() =>
            void router.navigate({ to: "/accounts/$accountId/deletion", params: { accountId } })
          }
        />
      }
    />
  );
}

const accountSettingsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/settings",
  beforeLoad: ownerOnly,
  component: AccountSettingsRoute,
});

function DeletionRoute() {
  const { accountId } = deletionRoute.useParams();
  const router = useRouter();
  return (
    <DeletionPage
      accountId={accountId}
      exportButton={<ExportButton accountId={accountId} />}
      onCanceled={() => void router.navigate({ to: "/" })}
    />
  );
}

const deletionRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/deletion",
  beforeLoad: whileDeleting,
  component: DeletionRoute,
});

export const accountRoutes = [
  membersRoute,
  workspacesRoute,
  accountSettingsRoute,
  deletionRoute,
] as const;
