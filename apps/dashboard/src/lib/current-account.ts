import type { Me } from "./session";

/**
 * The workspace the user is working in (customer-accounts/README.md: workspaces are tenants):
 * the one in `/w/{id}`, else the last opened (`lastWorkspaceId`), if they can still open it.
 */
export function currentWorkspaceId(
  me: Me,
  pathname: string,
  lastWorkspaceId: string | null = null,
): string | null {
  const id = /^\/w\/([^/]+)/.exec(pathname)?.[1];
  const opens = (candidate: string | null | undefined) =>
    candidate && me.workspaces.some((w) => w.id === candidate) ? candidate : null;
  return opens(id) ?? opens(lastWorkspaceId);
}

/**
 * The account the page is about: the one in `/accounts/{id}`, else the current workspace's, else
 * the one the user owns, else one they manage, else the first they belong to.
 */
export function currentAccountId(
  me: Me,
  pathname: string,
  lastWorkspaceId: string | null = null,
): string | null {
  const known = (id: string | undefined) =>
    id && me.accounts.some((a) => a.id === id) ? id : undefined;
  const fromPath = /^\/accounts\/([^/]+)/.exec(pathname)?.[1];
  const workspaceId = currentWorkspaceId(me, pathname, lastWorkspaceId);
  const fromWorkspace = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
  const byRole = (role: string) => me.accounts.find((a) => a.role === role)?.id;
  return (
    known(fromPath) ??
    known(fromWorkspace) ??
    byRole("owner") ??
    byRole("admin") ??
    me.accounts[0]?.id ??
    null
  );
}
