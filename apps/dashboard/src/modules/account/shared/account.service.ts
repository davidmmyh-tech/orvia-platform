import type { components } from "@orvistra/api-client";
import { api, API_URL, unwrap } from "@/lib/api";

/** API calls of the account module. Hooks and queries call these, never `api` directly. */

export type Member = components["schemas"]["MemberDto"];
export type Invite = components["schemas"]["InviteDto"];
export type Workspace = components["schemas"]["MeWorkspaceDto"];

const account = (accountId: string) => ({ params: { path: { accountId } } });

export async function listMembers(accountId: string, signal?: AbortSignal): Promise<Member[]> {
  return unwrap(
    await api.GET("/v1/accounts/{accountId}/members", { ...account(accountId), signal }),
  );
}

export async function setMemberAccess(
  accountId: string,
  memberId: string,
  workspaceIds: string[],
): Promise<void> {
  unwrap(
    await api.PUT("/v1/accounts/{accountId}/members/{memberId}/workspaces", {
      params: { path: { accountId, memberId } },
      body: { workspaceIds },
    }),
  );
}

export async function removeMember(accountId: string, memberId: string): Promise<void> {
  unwrap(
    await api.DELETE("/v1/accounts/{accountId}/members/{memberId}", {
      params: { path: { accountId, memberId } },
    }),
  );
}

export async function leaveAccount(accountId: string): Promise<void> {
  unwrap(await api.POST("/v1/accounts/{accountId}/leave", account(accountId)));
}

/** The owner makes someone an admin, or an admin a member. */
export async function setMemberRole(
  accountId: string,
  memberId: string,
  role: "admin" | "member",
): Promise<void> {
  unwrap(
    await api.PUT("/v1/accounts/{accountId}/members/{memberId}/role", {
      params: { path: { accountId, memberId } },
      body: { role },
    }),
  );
}

/** The owner and admins open every workspace and manage the account; members open what they were given. */
export const manages = (role: Member["role"]) => role !== "member";

export async function listInvites(accountId: string, signal?: AbortSignal): Promise<Invite[]> {
  return unwrap(
    await api.GET("/v1/accounts/{accountId}/invites", { ...account(accountId), signal }),
  );
}

export async function createInvite(
  accountId: string,
  body: { email: string; workspaceIds: string[] },
): Promise<Invite> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/invites", { ...account(accountId), body }),
  );
}

export async function resendInvite(accountId: string, inviteId: string): Promise<Invite> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/invites/{inviteId}/resend", {
      params: { path: { accountId, inviteId } },
    }),
  );
}

export async function revokeInvite(accountId: string, inviteId: string): Promise<void> {
  unwrap(
    await api.DELETE("/v1/accounts/{accountId}/invites/{inviteId}", {
      params: { path: { accountId, inviteId } },
    }),
  );
}

export async function createWorkspace(accountId: string, name: string): Promise<Workspace> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/workspaces", {
      ...account(accountId),
      body: { name },
    }),
  );
}

export async function renameWorkspace(workspaceId: string, name: string): Promise<Workspace> {
  return unwrap(
    await api.PATCH("/v1/workspaces/{workspaceId}", {
      params: { path: { workspaceId } },
      body: { name },
    }),
  );
}

/** Confirms the password, then deletes the workspace and its work. */
export async function deleteWorkspace(workspaceId: string, password: string): Promise<void> {
  unwrap(await api.POST("/v1/auth/password-confirmation", { body: { password } }));
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}", { params: { path: { workspaceId } } }));
}

export type AccountDeletion = components["schemas"]["AccountDeletionDto"];

export async function getAccountDeletion(
  accountId: string,
  signal?: AbortSignal,
): Promise<AccountDeletion> {
  return unwrap(
    await api.GET("/v1/accounts/{accountId}/deletion", { ...account(accountId), signal }),
  );
}

/** Confirms the password, then schedules the account's deletion. Returns the date it is deleted. */
export async function requestAccountDeletion(accountId: string, password: string): Promise<string> {
  unwrap(await api.POST("/v1/auth/password-confirmation", { body: { password } }));
  return unwrap(await api.POST("/v1/accounts/{accountId}/deletion", account(accountId))).dueAt;
}

export async function cancelAccountDeletion(accountId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/accounts/{accountId}/deletion", account(accountId)));
}

export type AccountExport = components["schemas"]["AccountExportDto"];

/** Asks for the account's ZIP. The worker builds it; while one is being prepared, this answers that one. */
export async function requestExport(accountId: string): Promise<AccountExport> {
  return unwrap(await api.POST("/v1/accounts/{accountId}/exports", account(accountId)));
}

/** The account's newest export; null when it has none, or the last one has expired. */
export async function getLatestExport(accountId: string, signal?: AbortSignal): Promise<AccountExport | null> {
  return unwrap(await api.GET("/v1/accounts/{accountId}/exports/latest", { ...account(accountId), signal })).export;
}

/** Where the browser downloads a ready export from: the API checks the session again there. */
export const exportFileUrl = (accountId: string, exportId: string): string =>
  `${API_URL}/v1/accounts/${accountId}/exports/${exportId}/file`;
