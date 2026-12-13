import { custom, keep, moduleRules, withParent } from "../../../infra/retention/retention-rule";
import { AccountDeletions } from "./domain/account-deletions";

/**
 * What the accounts module keeps and removes (docs/features/customer-accounts/deleting-accounts-and-users.md).
 * The purge itself is `AccountDeletions.purgeDue`: the rule only names it, so the daily retention run starts it.
 */
export const accountsRules = moduleRules("accounts", [
  custom({
    id: "accounts.purge",
    model: "Account",
    alsoCovers: ["User"],
    personalData: true,
    description: "An account is deleted 14 days after its owner asked, and the owner's user with it when they are in no other account or asked for it. Paused on its own by the flag account_purge_paused.",
    run: async (ctx) => {
      const deletions = ctx.get(AccountDeletions);
      if (ctx.mode === "dry") return { rowsDeleted: await deletions.countDue(), rowsAnonymised: 0 };
      const result = await deletions.purgeDue(ctx.outOfTime);
      // Failed purges and those past the time budget stay scheduled, and are tried again the next day.
      return { rowsDeleted: result.purged, rowsAnonymised: 0, moreLeft: !result.paused && (await deletions.countDue()) > 0 };
    },
  }),
  withParent({ id: "accounts.members", model: "AccountMember", parent: "Account", personalData: true, description: "Memberships go when their account goes (and when their user goes)." }),
  withParent({ id: "accounts.workspaces", model: "Workspace", parent: "Account", personalData: false, description: "Workspaces go when their account goes." }),
  withParent({ id: "accounts.workspace_access", model: "WorkspaceAccess", parent: "Workspace", personalData: false, description: "Who may open a workspace goes with the workspace (and with the membership)." }),
  withParent({ id: "accounts.suspensions", model: "AccountSuspension", parent: "Account", personalData: true, description: "The record of each suspension, lifted ones included, stays while the account exists and goes with it." }),
  keep({
    id: "accounts.deletions",
    model: "AccountDeletion",
    personalData: false,
    description: "The record that an account was deleted, and when: ids and dates only.",
    reason: "It is the only proof that a deletion was asked for and carried out, kept for support and for a privacy request. It holds ids and dates, and no name or email.",
    reviewBy: "2027-12-01",
  }),
]);
