# Members and workspaces (customer accounts, part B)

**Apps:** api, dashboard
**Status:** built (2026-12-12); flag `customer_invites` off by default

## Purpose

An account's owner, and the admins they choose, bring people in to work on their businesses. They invite a person by email, choose which workspaces that person can open, and can change or remove that access later. Admins and members can leave. The owner and admins also add, rename and delete workspaces, and anyone with more than one workspace switches between them.

## Main flow

```mermaid
sequenceDiagram
    participant Admin as Dashboard (owner or admin)
    participant API
    participant Mail as Worker + email port
    participant Person as Dashboard (invitee)
    Admin->>API: invite email + workspaces
    API->>API: invites row (token hash, 7 days)
    API->>Mail: invite email (link with #token=)
    Person->>API: preview (token)
    API-->>Person: inviter and workspace names, invited email, has a user?
    alt the email has no user
        Person->>API: accept (token, name, password)
    else the email has a user
        Person->>API: accept (token, password), or accept (token) when already signed in as them
    end
    API->>API: create or reuse user, add member + workspace access, invite used
    API-->>Person: session, first workspace
```

- **Accepting proves the inbox.** A new user created by accepting is verified; no second email.
- **An existing user accepts on the invite page** with their password (or one click when already signed in as that email). No round trip through `/sign-in`, so the token never has to survive a redirect. Wrong passwords count toward the sign-in delay of part A.
- **Signed in as someone else:** the page says the invite is for another email and offers to sign out. It never joins the wrong person.

```mermaid
stateDiagram-v2
    [*] --> pending: invites_create
    pending --> pending: invites_resend (new token)
    pending --> accepted: invites_accept
    pending --> revoked: invites_revoke
    pending --> expired: 7 days
    accepted --> [*]
    revoked --> [*]
    expired --> [*]
```

## Roles

Agreed 2026-12-12. Each account has three roles; a higher one can do everything a lower one can.

| Role | How many | Can |
| --- | --- | --- |
| `owner` | exactly one; the person who signed up | everything below, plus: make someone an admin or a member, remove an admin, export and delete the account (part C) |
| `admin` | any number | open every workspace; invite (always as a member); change a member's workspaces; remove a member; add, rename and delete workspaces; leave |
| `member` | any number | open the workspaces they were given; leave |

- **Ownership never moves.** There is no transfer. The owner cannot leave, be removed or change role (`owner_cannot_leave`); to end it, they delete the account.
- **A user owns at most one account.** They can be an admin or a member in any number of others.
- **Someone who owns none can start their own** (agreed 2026-12-14): a person who joined by invite, left or was removed has no other way to one, since sign-up refuses an email that already has a user. It asks what sign-up asks about the business (its name) and does the same: the account, its first workspace, the owner, and the free AI credits once per owner email ([free-account.md](../billing/free-account.md)). They keep their place in the accounts shared with them. With `customer_signup` off it answers `signup_closed`, and from outside Egypt `signup_country_not_allowed`, as sign-up (sign-up-and-sign-in.md).
- **Admins never act on the owner or another admin**: changing a role, removing an admin, or setting the workspaces of the owner or an admin answers `forbidden`.
- **Made an admin**, a person opens every workspace, and their `workspace_access` rows are dropped. **Made a member**, they keep every workspace as rows, so nothing disappears until it is changed. Either way they get a "your role changed" email.

## Data

```mermaid
erDiagram
    accounts ||--o{ invites : has
    invites ||--o{ invite_workspaces : "will open"
    workspaces ||--o{ invite_workspaces : "offered in"
    account_members ||--o{ workspace_access : "may open"
```

- **`invites`:** account, email (lowercase), token hash, invited by (member id), expiry, created. Accepted and revoked invites are deleted, expired ones by the daily retention run (data-retention.md); the audit trail keeps the history.
- **One open invite per email per account.** Inviting the same email again replaces the old invite (new token, new workspaces).
- **`invite_workspaces`:** the workspaces the person gets on accepting. At least one.

## Routes

**Pages** (dashboard)

| Path | Who can open it | Otherwise |
| --- | --- | --- |
| `/invite#token=…` | anyone | token refused: "this invite doesn't work anymore, ask for a new one"; signed in as another email: asked to sign out first |
| `/accounts/{accountId}/members` | the account's owner and admins | a member of the account: `/`; anyone else: `/`; signed out: `/sign-in?redirect=…`; account being deleted: its deletion page for the owner, `/` for an admin |
| `/accounts/{accountId}/workspaces` | the account's owner and admins | as above |
| `/settings/profile` (adds "Your accounts", and "Start your own account" for someone who owns none; `?start=true` opens its dialog) | signed in | part A |

The dashboard's layout (design/UserDashboard.dc.html) is a top bar, a side bar and the page. The top bar holds the workspace menu: the workspace being worked in, with the user's role in its account; it lists every workspace, grouped into "Your account" and "Shared by {the owner's name}" (accounts have no name of their own), and ends with "Add workspace" for the owner and admins (it opens the add dialog on the account's workspaces page, `?add=true`; into the current account when they manage it, else the one they own). The side bar holds the work: Chat (the Team chat, the workspace's home at `/w/{workspaceId}`, decided 2026-12-23) and Dashboard (`/w/{workspaceId}/dashboard`), then each feature's own page in a group under a small heading (decided 2026-12-22): Setup (Your business, Your brand, Files), Work (Your team, Tasks, Campaigns, Calendar), Social (Channels, Analytics), Store (Your website, Products, Discounts), Selling (Orders, Messages, Shoppers, Sales, Revenue) and Coming soon (Social messages, Online payment until `store_payments` is on, Couriers and Marketplaces, each marked "Soon"; decided 2026-12-26). A group with no page the person sees is left out, and so is one they switched off under "Customize the menu" ([command-search.md](../command-search.md)). Each heading opens and closes its group: one never touched is open only while it holds the current page (Coming soon is always open, with no way to close it), reaching a page opens its group, and what the person opens or closes is kept in the browser; a closed Selling still shows the orders waiting. Only one page is marked current, the deepest the address is under (Tasks, not Your team above it); below 1024px the side bar folds into one row and the headings are not shown. There is no approvals page (removed 2026-12-16): drafts are reviewed and approved from the team room. At its foot, the user menu: their name and email, Your profile, Language (saved on the profile, optimistic), light or dark and Customize the menu (both kept in the browser), Members, Workspaces and Billing for the owner and admins of the current workspace's account, Account settings for its owner, and Sign out. `/` with no workspace to open says so ("No workspace yet") instead of redirecting.

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/accounts/{accountId}/members` | `members_list` | the owner and admins |
| `PUT /v1/accounts/{accountId}/members/{memberId}/workspaces` | `members_setAccess` | the owner and admins, for a member |
| `PUT /v1/accounts/{accountId}/members/{memberId}/role` | `members_setRole` | the owner |
| `DELETE /v1/accounts/{accountId}/members/{memberId}` | `members_remove` | the owner (anyone but themselves); an admin (members only) |
| `POST /v1/accounts/{accountId}/leave` | `members_leave` | an admin or member of the account |
| `POST /v1/me/account` | `users_startAccount` | a signed-in user who owns no account, rate limited |
| `GET /v1/accounts/{accountId}/invites` | `invites_list` | the owner and admins |
| `POST /v1/accounts/{accountId}/invites` | `invites_create` | the owner and admins, rate limited |
| `POST /v1/accounts/{accountId}/invites/{inviteId}/resend` | `invites_resend` | the owner and admins, rate limited |
| `DELETE /v1/accounts/{accountId}/invites/{inviteId}` | `invites_revoke` | the owner and admins |
| `POST /v1/invites/preview` | `invites_preview` | anyone with a token, rate limited |
| `POST /v1/invites/accept` | `invites_accept` | anyone with a token, rate limited |
| `POST /v1/accounts/{accountId}/workspaces` | `workspaces_create` | the owner and admins |
| `PATCH /v1/workspaces/{workspaceId}` | `workspaces_rename` | the owner and admins of the workspace's account |
| `DELETE /v1/workspaces/{workspaceId}` | `workspaces_delete` | the owner and admins of the workspace's account, password entered in the last 10 minutes |

Someone who is not a member of the account, or cannot open the workspace, gets `not_found`, so ids cannot be probed. A role below the one a route needs gets `forbidden`. Preview and accept take the token in the body, never the URL, so it stays out of logs.

## Actions

```mermaid
flowchart LR
    members["/accounts/{id}/members"] -- Invite --> inviteDlg[invite dialog]
    members -- Workspaces --> accessDlg[access dialog]
    members -- Remove --> removeDlg[confirm]
    members -- "Make admin / Make member" --> members
    members -- "Resend / Revoke (invite row)" --> members
    mail[invite email] --> invite["/invite"] -- Join --> ws["/w/{workspaceId}"]
    wspage["/accounts/{id}/workspaces"] -- "Add / Rename" --> wspage
    wspage -- Delete --> deleteDlg[password] --> wspage
    profile["/settings/profile"] -- Leave --> leaveDlg[confirm] --> profile
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Invite | members page, dialog: email and workspaces; owner or admin | `invites_create` | waits | invite row appears, email sent; `already_member`, `validation_failed`, `rate_limited`, `invites_closed`, `limit_reached`, `plan_required`. At the account's limit of users the button is replaced: "Buy more" or "Choose a plan" for the owner, a disabled button and why for an admin (`LimitGate`). With the flag off it is disabled and says why (`FlagGate`) |
| Resend invite | invite row; owner or admin | `invites_resend` | waits | new link sent, the old one stops working; `not_found`, `rate_limited` |
| Revoke invite | invite row, confirm; owner or admin | `invites_revoke` | waits | row gone, the link stops working; `not_found` |
| Open invite | `/invite`, anyone | `invites_preview` | spinner | who invited them, to which workspaces, and the invited email; `token_invalid`; `account_pending_deletion` or `account_suspended` while the account is being deleted or is suspended (the invite works again after) |
| Join | `/invite`: new person gives name and password; existing user gives password, or one click when signed in as them | `invites_accept` | waits | signed in, sent to the first workspace given; `token_invalid`, `invalid_credentials`, `sign_in_delayed`, `invite_for_other_user`, `account_pending_deletion`, `account_suspended` |
| Change workspace access | member row, dialog with a checkbox per workspace; owner or admin | `members_setAccess` | waits | applies from the member's next request; `not_found`, `validation_failed` (at least one) |
| Remove someone | member row, confirm; the owner (members and admins), an admin (members) | `members_remove` | waits | row gone, they lose the account at their next request, "removed" email; `not_found`, `forbidden` |
| Make admin / Make member | admin or member row; owner | `members_setRole` | optimistic: the row changes at once, goes back with the error on refusal | they are emailed; `not_found`, `owner_cannot_leave` |
| Leave account | `/settings/profile` "Your accounts", confirm; admin or member | `members_leave` | waits | account gone from their list and from the workspace menu; they stay on the profile; `owner_cannot_leave` |
| Add workspace | workspaces page or the top bar workspace menu, dialog: name; owner or admin | `workspaces_create` | waits | the owner and admins open it at once; members get it only when given access; `limit_reached`, `plan_required`, `validation_failed`. At the account's limit of workspaces the button is replaced as for Invite (`LimitGate`) |
| Rename workspace | workspace row, dialog; owner or admin | `workspaces_rename` | waits | new name everywhere; `not_found`, `validation_failed` |
| Delete workspace | workspace row, dialog with password; owner or admin; not shown for the last workspace | `auth_confirmPassword`, then `workspaces_delete` | waits | row gone, members who had it emailed; wrong password under its field; `last_workspace`, `not_found` |
| Switch workspace | top bar workspace menu; anyone | none (`auth_me` data) | instant | `/w/{workspaceId}` |
| Open an account | `/settings/profile` "Your accounts", **Open**; anyone | none (`auth_me` data) | instant | the first workspace they can open in it |
| Start your own account | `/settings/profile`, or "No workspace yet", **Start your account**, a dialog: business name; someone who owns no account | `users_startAccount` | **Start account** disabled; dialog cannot close | its first workspace opens; audited `account.started`; errors in the dialog. `account_already_owned`, `signup_closed`, `signup_country_not_allowed`, `validation_failed` |

## Rules and edge cases

- **Who does what** is in [Roles](#roles). A member works in the workspaces they were given and can leave.
- **The owner and admins open every workspace**, with no `workspace_access` rows. A member opens only theirs.
- **Access is checked on every request** under `/v1/workspaces/{workspaceId}/…` and `/v1/accounts/{accountId}/…`, from the database. Changes and removals take effect at once, with no session to end. Part B builds this guard; later features put their routes behind it.
- **Inviting an existing member** answers `already_member`. Inviting someone who belongs to other accounts is fine: a user can be in many accounts.
- **Invite emails** go in the invitee's language when the email has a user, else in the inviter's. Per address: 3 invite emails an hour, whichever account sends them (the part A quota, `rate_limited` once over).
- **Changing a role** is one transaction with its audit event. It needs no password: it gives no more than the owner already has, and is undone the same way.
- **Removing or leaving** keeps the user: they may be in other accounts. A user left in no account still signs in, and the dashboard tells them they have no workspace yet and offers to start their own.
- **Moving between accounts is switching workspace.** There is no "current account" to choose: the account pages, the credits and the plan notices follow the workspace being worked in.
- **What a member learns of a shared account** from `auth_me`: their role, the owner's name, the workspaces they can open, and its plan state and usage (for the notices).
- **Deleting a workspace** is immediate, with no grace period or export (those are for deleting the account, part C). It needs the password entered in the last 10 minutes; the dialog always asks for it. The last workspace cannot be deleted (`last_workspace`): an account keeps at least one, and removing everything is deleting the account. The account row is locked while checking, so two deletes at once cannot remove the last two. Members who could open it lose it at once and get a "workspace deleted" email; one left with none sees "No workspace yet". Invites that gave only this workspace are deleted with it; other invites lose it from their list. Each later feature that stores work in a workspace adds its own clean-up to this step. Billing does not change.
- **Limits come from the plan** (`Entitlements.check`, [packages-and-prices.md](../billing/packages-and-prices.md)): `invites_create` counts the account's members and open invites against its users, `workspaces_create` its unlocked workspaces, each inside the transaction that adds. Over the limit answers `limit_reached`, or `plan_required` when the account has no plan. An invite holds its place from the moment it is sent, so accepting is never checked against a limit.
- **A locked workspace** (beyond what the plan and its paid slots cover, [renewing-lines.md](../billing/renewing-lines.md)) is marked in the workspace menu and the workspaces list, and its pages carry a notice. It can be read, deleted and its channels disconnected; nothing else changes in it until the owner unlocks it from billing.
- **Kill switch:** flag `customer_invites`, off by default. Off: `invites_create` and `invites_resend` answer `invites_closed`; invites already sent can still be accepted, and everything else keeps working.
- **Audit events** (actor type `user`): `invite.created`, `invite.revoked`, `member.joined`, `account.started`, `member.access_changed`, `member.removed`, `member.left`, `member.role_changed`, `workspace.created`, `workspace.renamed`, `workspace.deleted`. Each in the same transaction as the change.
- **Arabic:** every page, error and email in English and Arabic. Emails, names and workspace names keep their own direction (`bdi`).
- **Logs:** account, member, invite and workspace ids only; never an email address or token.

## Decisions

Agreed 2026-12-12 (5 and 6 replace the single admin and transfer admin, the same day):

1. Only the owner and admins see the member list.
2. An invite gives at least one workspace.
3. Admin monitoring (invites sent and accepted, members per account) goes in part D's account views.
4. Deleting a workspace moves here from part C: immediate, the last one stays, its members are emailed.
5. Three roles: one owner per account, a user owns at most one, admins and members any number. Only the owner deletes the account or changes roles; admins invite members only.
6. No ownership transfer at all.

Agreed 2026-12-14: a user stays able to work in several accounts; someone who owns none can start their own.

## Links

- Part A: [sign-up-and-sign-in.md](sign-up-and-sign-in.md)
- New error codes: `already_member`, `owner_cannot_leave`, `invite_for_other_user`, `invites_closed`
- New emails: invite, removed from an account, your role changed

## Code map

<!-- code-map
start: apps/api/src/modules/customer/accounts/features/members/members.service.ts
files:
  apps/api/src/modules/core/accounts/**
  !apps/api/src/modules/core/accounts/domain/account-deletions.ts
  !apps/api/src/modules/core/accounts/domain/account-lifecycle.ts
  !apps/api/src/modules/core/accounts/domain/deletion.dto.ts
  !apps/api/src/modules/core/accounts/accounts.jobs.module.ts
  apps/api/src/modules/customer/accounts/**
  !apps/api/src/modules/customer/accounts/features/account-deletion/**
  !apps/api/src/modules/customer/accounts/features/delete-me/**
  !apps/api/src/modules/customer/accounts/features/export/**
  apps/api/src/modules/customer/auth/features/start-account/**
  apps/dashboard/src/modules/account/**
  !apps/dashboard/src/modules/account/features/delete-account/**
  !apps/dashboard/src/modules/account/features/deletion/**
  !apps/dashboard/src/modules/account/shared/deletion-summary.tsx
  !apps/dashboard/src/modules/account/shared/export-button.tsx
  !apps/dashboard/src/modules/account/shared/use-export-account.ts
  apps/dashboard/src/modules/auth/features/accept-invite/**
  apps/dashboard/src/modules/settings/features/start-account/**
  apps/dashboard/src/modules/settings/features/your-accounts/**
  apps/dashboard/src/modules/workspace/**
  !apps/dashboard/src/modules/workspace/features/workspace-home/**
  apps/dashboard/src/lib/current-account*
  apps/dashboard/src/lib/workspace-menu*
  apps/api/test/integration/members-and-workspaces.int-spec.ts
  apps/api/test/integration/isolation.int-spec.ts
  apps/dashboard/e2e/invites.spec.ts
uses:
  core/auth: the signed-in person, and opening an account for someone who has none
  core/flags: `customer_invites` turns invites on
  core/entitlements: the people and workspace limits
  core/notifications: invite and removal emails
  core/sites: a deleted workspace's store address is held
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/customer/accounts/features/members/members.service.ts`. The rules of an account's members (members-and-workspaces.md): who may change whom, what a role opens, removing and leaving. The owner is never changed or removed: ownership never moves.

**`apps/api/src/modules/core/accounts/`**

| File | What it is for |
| --- | --- |
| `accounts.module.ts` | Accounts, their members and their workspaces (docs/features/customer-accounts/members-and-workspaces.md): who is in an account with which role, the guards that check it on every account and workspace route, and deleting an account. |
| `retention.ts` | What the accounts module keeps and removes (docs/features/customer-accounts/deleting-accounts-and-users.md). The purge itself is `AccountDeletions.purgeDue`: the rule only names it, so the daily retention run starts it. |

**`apps/api/src/modules/core/accounts/domain/`**

| File | What it is for |
| --- | --- |
| `account-access.guard.ts` | Checks, from the database on every request, that the signed-in customer may use the account or workspace in the path (customer-accounts/README.md, Workspace requests). |
| `accounts.events.ts` | Log event names (backend-logging skill). Ids only: never an email, name or token. |
| `errors.ts` | The refusals of the accounts module, each with its `errorCode`. One place, so the same refusal always answers the same way. |
| `fields.ts` | Validation shared by the bodies that carry workspaces: a list of workspace ids, and a workspace's name. |
| `membership.ts` | The caller's membership of the account a route is about, set by AccountAccessGuard. |
| `uuid.ts` | An id from the path that cannot be a row id answers not_found, like a missing one, before any query. |
| `workspace-locks.ts` | A locked workspace (docs/features/billing/renewing-lines.md): beyond what the account's plan and paid slots cover. It can be read and exported, and nothing runs or changes in it until it is unlocked. |
| `workspace-names.ts` | Workspace names for an email sentence, joined in the reader's language. |
| `workspace-ref.dto.ts` | A workspace named in a member, invite or invite preview. |

**`apps/api/src/modules/customer/accounts/`**

| File | What it is for |
| --- | --- |
| `accounts.module.ts` | Dashboard routes for members, invites, workspaces and account deletion. |

**`apps/api/src/modules/customer/accounts/features/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `accept-invite/accept-invite.controller.ts` | Public: the invite link is the proof. The token travels in the body, never the URL. |  |
| `accept-invite/accept-invite.dto.ts` | New person: name, password and language. Existing user: their password, or nothing when the request is already signed in as them. |  |
| `accept-invite/accept-invite.service.ts` | Joining from an invite link (members-and-workspaces.md). Accepting proves the inbox, so a new user created here is verified. | `AccountMember`, `Invite`, `PendingSignup`, `User`, `WorkspaceAccess` |
| `invites/invites.controller.ts` | The account's owner and admins list, send, resend and revoke invites (members-and-workspaces.md). |  |
| `invites/invites.dto.ts` | What inviting someone takes, and an open invite as the API answers it (members-and-workspaces.md). |  |
| `invites/invites.service.ts` | The owner and admins' side of invites (members-and-workspaces.md). Accepting is AcceptInviteService. | `Invite` |
| `members/members.controller.ts` | The account's members: listing them, setting a member's role and workspaces, removing someone, and leaving (members-and-workspaces.md). |  |
| `members/members.dto.ts` | A member as the API answers it, and the bodies that set a role and a member's workspaces (members-and-workspaces.md). |  |
| `members/members.service.ts` | The rules of an account's members (members-and-workspaces.md): who may change whom, what a role opens, removing and leaving. The owner is never changed or removed: ownership never moves. | `AccountMember`, `WorkspaceAccess` |
| `workspaces/workspaces.controller.ts` | The account's owner and admins add, rename and delete workspaces (members-and-workspaces.md). Deleting needs a recent password. |  |
| `workspaces/workspaces.service.ts` | Adding, renaming and deleting an account's workspaces (members-and-workspaces.md). Who may call what is the controller's job. | `Invite`, `Workspace` |

**`apps/api/src/modules/customer/auth/features/`**

| File | What it is for |
| --- | --- |
| `start-account/start-account.controller.ts` | A signed-in user who owns no account starts their own (members-and-workspaces.md): someone who joined by invite, left or was removed has no other way to one, since sign-up refuses their email. |
| `start-account/start-account.service.ts` | A signed-in user who owns no account starts their own (members-and-workspaces.md). The same as completing a sign-up: the account, its first workspace, the owner, and the free AI credits. |

**`apps/dashboard/src/lib/`**

| File | What it is for |
| --- | --- |
| `current-account.ts` | The account the page is about: the one in `/accounts/{id}`, else the current workspace's, else the one the user owns, else one they manage, else the first they belong to. |
| `workspace-menu.tsx` | The top bar's workspace menu. Workspaces are tenants: each has its own data and work, and switching is navigation, with no server state. |

**`apps/dashboard/src/modules/account/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the account module. Other code imports only from here. |
| `messages.ts` | Account module strings (`account.*`): members, invites and workspaces. Arabic copy needs native review before launch. |
| `routes.tsx` | The dashboard's account pages: members, workspaces, settings and deletion, under `/accounts/$accountId` (members-and-workspaces.md, Routes). Who may open each is checked here. |

**`apps/dashboard/src/modules/account/features/`**

| File | What it is for |
| --- | --- |
| `account-settings/account-settings.page.tsx` | The account's own settings: export, and delete. The admin only (the route and the API check). |
| `add-workspace/add-workspace.dialog.tsx` | Adds a workspace. Open state comes from the page (`?add`, which the workspace menu links to). |
| `delete-workspace/delete-workspace.dialog.tsx` | UI only; see useDeleteWorkspace. Waits for the API: it deletes work. |
| `delete-workspace/use-delete-workspace.ts` | Confirms the password, then deletes the workspace. A wrong password shows under its field. |
| `invite-actions/invite-actions.tsx` | Send again (waits, then says so) and Revoke (asks first) for one invite row. |
| `invite/invite.dialog.tsx` | UI only; see useInvite. |
| `invite/invite.schema.ts` | The invite form's rules: an email and the workspaces it opens. Mirrors the API's invite body. |
| `invite/use-invite.ts` | Sends an invite; an email already in the account shows under its field. No markup. |
| `member-access/member-access.dialog.tsx` | UI only; see useMemberAccess. |
| `member-access/use-member-access.ts` | Replaces a member's workspaces; waits for the API. No markup. |
| `member-role/member-role.button.tsx` | The owner's role switch on an admin's or member's row. UI only; the change shows at once (see useMemberRole). |
| `member-role/use-member-role.ts` | The owner's "Make admin" / "Make member": the list shows the change at once, goes back if the API refuses, and refetches when done (the workspaces column follows the role). |
| `members/members.page.tsx` | Members, then invites waiting. The owner and admins (the route and the API check). |
| `remove-member/remove-member.dialog.tsx` | Removes a member after asking. Waits for the API: it ends someone's access. |
| `rename-workspace/rename-workspace.dialog.tsx` | The dialog that renames a workspace, opened from its row. |
| `workspaces/workspaces.page.tsx` | The account's workspaces. The admin only (the route and the API check). |

**`apps/dashboard/src/modules/account/shared/`**

| File | What it is for |
| --- | --- |
| `account-queries.ts` | The account module's reads with their cache keys, and what is read again after a change to the account. |
| `account.service.ts` | API calls of the account module. Hooks and queries call these, never `api` directly. |
| `confirm-dialog.tsx` | A yes-or-cancel question before a change that waits for the API. Shows the refusal, if any. |
| `use-workspace-name.ts` | A workspace name form: waits for `save`, then calls `onSaved`. No markup. |
| `workspace-checkboxes.tsx` | One checkbox per workspace, as a labelled group whose error is read with it. |
| `workspace-name.dialog.tsx` | One name field in a dialog: adding and renaming a workspace. UI only; see useWorkspaceName. |

**`apps/dashboard/src/modules/auth/features/`**

| File | What it is for |
| --- | --- |
| `accept-invite/accept-invite.page.tsx` | UI only; see useAcceptInvite. |
| `accept-invite/accept-invite.schema.ts` | The accept-invite form's rules: for a new person, a name and a new password typed twice. Mirrors the API's rules. |
| `accept-invite/use-accept-invite.ts` | The invite link: reads it, then joins as a new person (name, password), an existing user (password), or the signed-in user (one click). Never joins someone signed in as another email. |

**`apps/dashboard/src/modules/settings/features/`**

| File | What it is for |
| --- | --- |
| `start-account/start-account.card.tsx` | For a user who owns no account (they joined someone else's, left or were removed): starts their own, with its first workspace. `startOpen`: the page was opened to do this. |
| `start-account/start-account.schema.ts` | What sign-up asks about the business: its name. |
| `start-account/use-start-account.ts` | Starts the user's own account; waits for the API, refreshes `me` (the new account and its workspace), then hands the workspace to the page. No markup. |
| `your-accounts/use-leave-account.ts` | Leaves an account; waits for the API, then refreshes `me` (accounts and workspaces). No markup. |
| `your-accounts/your-accounts.card.tsx` | Each account the user is in: their role, its workspaces, Open (its first workspace: how to move to it from here), Manage (the owner and admins) and Leave (all but the owner). |

**`apps/dashboard/src/modules/workspace/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the workspace module. Other code imports only from here. |
| `messages.ts` | Workspace module strings (`workspace.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | `/` opens the last workspace opened, else the first; with none, says so (sign-up-and-sign-in.md, Routes). |

**`apps/dashboard/src/modules/workspace/features/`**

| File | What it is for |
| --- | --- |
| `no-workspace/no-workspace.page.tsx` | A signed-in user with no workspace to open: in no account, given none yet, or their accounts are being deleted (members-and-workspaces.md; deleting-accounts-and-users.md). |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/auth` | the signed-in person, and opening an account for someone who has none | `AuthenticatedUser`, `COUNTRY_HEADER`, `CUSTOMER_SESSION_COOKIE`, `CurrentUser`, `CustomerAuthEvent`, `DashboardLinks`, `EmailQuota`, `INVITE_TOKEN_MS`, `MeWorkspaceDto`, `PasswordHasher`, `SignInLimiter`, `SignupCompleter`, `SignupGate`, `TokenField`, `UserSessionStore`, `assertRecentPassword`, `hashToken`, `invalidCredentials`, `looksLikeToken`, `newToken`, `normalizeEmail`, `setCustomerSessionCookie`, `tokenInvalid` |
| `core/entitlements` | the people and workspace limits | `Entitlements` |
| `core/flags` | `customer_invites` turns invites on | `FeatureFlags` |
| `core/notifications` | invite and removal emails | `Notifications` |
| `core/sites` | a deleted workspace's store address is held | `Stores` |

**Tests**

- `apps/api/test/integration/isolation.int-spec.ts`
- `apps/api/test/integration/members-and-workspaces.int-spec.ts`
- `apps/dashboard/e2e/invites.spec.ts`
- `apps/dashboard/src/lib/current-account.test.ts`
- `apps/dashboard/src/lib/workspace-menu.test.tsx`
- `apps/dashboard/src/modules/account/features/delete-workspace/delete-workspace.dialog.test.tsx`
- `apps/dashboard/src/modules/account/features/invite/invite.dialog.test.tsx`
- `apps/dashboard/src/modules/account/features/invite/invite.schema.test.ts`
- `apps/dashboard/src/modules/account/features/member-role/member-role.button.test.tsx`
- `apps/dashboard/src/modules/account/features/members/members.page.test.tsx`
- `apps/dashboard/src/modules/account/features/workspaces/workspaces.page.test.tsx`
- `apps/dashboard/src/modules/account/shared/export-button.test.tsx`
- `apps/dashboard/src/modules/auth/features/accept-invite/accept-invite.page.test.tsx`
- `apps/dashboard/src/modules/auth/features/accept-invite/accept-invite.schema.test.ts`
- `apps/dashboard/src/modules/settings/features/start-account/start-account.card.test.tsx`
<!-- /code-map -->
