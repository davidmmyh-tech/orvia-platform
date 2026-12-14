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
- **Someone who owns none can start their own** (agreed 2026-12-14): a person who joined by invite, left or was removed has no other way to one, since sign-up refuses an email that already has a user. It asks what sign-up asks about the business (its name and billing country) and does the same: the account, its first workspace, the owner, the trial. They keep their place in the accounts shared with them. With `customer_signup` off it answers `signup_closed`.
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

The dashboard's layout (design/UserDashboard.dc.html) is a top bar, a side bar and the page. The top bar holds the workspace menu: the workspace being worked in, with the user's role in its account; it lists every workspace, grouped into "Your account" and "Shared by {the owner's name}" (accounts have no name of their own), and ends with "Add workspace" for the owner and admins (it opens the add dialog on the account's workspaces page, `?add=true`; into the current account when they manage it, else the one they own). The side bar holds the work (Home, Approvals). At its foot, the user menu: their name and email, Your profile, Language (saved on the profile, optimistic), Members and Workspaces for the owner and admins of the current workspace's account, Account settings for its owner, and Sign out. `/` with no workspace to open says so ("No workspace yet") instead of redirecting.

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
| `POST /v1/invites/preview` | `invites_preview` | anyone with a token |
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
    profile["/settings/profile"] -- Leave --> leaveDlg[confirm] --> home["/"]
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Invite | members page, dialog: email and workspaces; owner or admin | `invites_create` | waits | invite row appears, email sent; `already_member`, `validation_failed`, `rate_limited`, `invites_closed` |
| Resend invite | invite row; owner or admin | `invites_resend` | waits | new link sent, the old one stops working; `not_found`, `rate_limited` |
| Revoke invite | invite row, confirm; owner or admin | `invites_revoke` | waits | row gone, the link stops working; `not_found` |
| Open invite | `/invite`, anyone | `invites_preview` | spinner | who invited them, to which workspaces, and the invited email; `token_invalid` |
| Join | `/invite`: new person gives name and password; existing user gives password, or one click when signed in as them | `invites_accept` | waits | signed in, sent to the first workspace given; `token_invalid`, `invalid_credentials`, `sign_in_delayed`, `invite_for_other_user` |
| Change workspace access | member row, dialog with a checkbox per workspace; owner or admin | `members_setAccess` | waits | applies from the member's next request; `not_found`, `validation_failed` (at least one) |
| Remove someone | member row, confirm; the owner (members and admins), an admin (members) | `members_remove` | waits | row gone, they lose the account at their next request, "removed" email; `not_found`, `forbidden` |
| Make admin / Make member | admin or member row; owner | `members_setRole` | optimistic: the row changes at once, goes back with the error on refusal | they are emailed; `not_found`, `owner_cannot_leave` |
| Leave account | `/settings/profile` "Your accounts", confirm; admin or member | `members_leave` | waits | account gone from their list, `/`; `owner_cannot_leave` |
| Add workspace | workspaces page or the top bar workspace menu, dialog: name; owner or admin | `workspaces_create` | waits | the owner and admins open it at once; members get it only when given access |
| Rename workspace | workspace row, dialog; owner or admin | `workspaces_rename` | waits | new name everywhere; `not_found`, `validation_failed` |
| Delete workspace | workspace row, dialog with password; owner or admin; not shown for the last workspace | `auth_confirmPassword`, then `workspaces_delete` | waits | row gone, members who had it emailed; wrong password under its field; `last_workspace`, `not_found` |
| Switch workspace | top bar workspace menu; anyone | none (`auth_me` data) | instant | `/w/{workspaceId}` |
| Open an account | `/settings/profile` "Your accounts", **Open**; anyone | none (`auth_me` data) | instant | the first workspace they can open in it |
| Start your own account | `/settings/profile`, or "No workspace yet", **Start your account**, a dialog: business name, country; someone who owns no account | `users_startAccount` | **Start account** disabled; dialog cannot close | its first workspace opens; audited `account.started`; errors in the dialog. `account_already_owned`, `signup_closed`, `validation_failed` |

## Rules and edge cases

- **Who does what** is in [Roles](#roles). A member works in the workspaces they were given and can leave.
- **The owner and admins open every workspace**, with no `workspace_access` rows. A member opens only theirs.
- **Access is checked on every request** under `/v1/workspaces/{workspaceId}/…` and `/v1/accounts/{accountId}/…`, from the database. Changes and removals take effect at once, with no session to end. Part B builds this guard; later features put their routes behind it.
- **Inviting an existing member** answers `already_member`. Inviting someone who belongs to other accounts is fine: a user can be in many accounts.
- **Invite emails** go in the invitee's language when the email has a user, else in the inviter's. Per email and account: 3 invite emails an hour (the part A quota).
- **Changing a role** is one transaction with its audit event. It needs no password: it gives no more than the owner already has, and is undone the same way.
- **Removing or leaving** keeps the user: they may be in other accounts. A user left in no account still signs in, and the dashboard tells them they have no workspace yet and offers to start their own.
- **Moving between accounts is switching workspace.** There is no "current account" to choose: the account pages, the credits and the plan notices follow the workspace being worked in.
- **What a member learns of a shared account** from `auth_me`: their role, the owner's name, the workspaces they can open, and its plan state and usage (for the notices). Not its billing country or currency.
- **Deleting a workspace** is immediate, with no grace period or export (those are for deleting the account, part C). It needs the password entered in the last 10 minutes; the dialog always asks for it. The last workspace cannot be deleted (`last_workspace`): an account keeps at least one, and removing everything is deleting the account. The account row is locked while checking, so two deletes at once cannot remove the last two. Members who could open it lose it at once and get a "workspace deleted" email; one left with none sees "No workspace yet". Invites that gave only this workspace are deleted with it; other invites lose it from their list. Each later feature that stores work in a workspace adds its own clean-up to this step. Billing does not change.
- **No limits on members or workspaces in part B.** Seats and workspaces per plan come with packages and subscriptions (plan 05).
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
