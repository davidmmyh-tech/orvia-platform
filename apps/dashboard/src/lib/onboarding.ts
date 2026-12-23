/**
 * Where onboarding holds the owner (docs/features/onboarding.md): while the API answers an account
 * onboarding in `me`, every page of its workspaces leads to its onboarding page; account, billing
 * and profile pages are not workspace pages and stay open. Pure: the signed-in route redirects.
 */
import type { Me } from "./session.service";

/** The workspace whose onboarding page this path must lead to, or null when the path is free. */
export function onboardingHold(me: Pick<Me, "accounts" | "workspaces">, pathname: string): string | null {
  const match = /^\/w\/([^/]+)(\/.*)?$/.exec(pathname);
  if (!match) return null;
  const workspace = me.workspaces.find((w) => w.id === match[1]);
  const onboarding = workspace && me.accounts.find((a) => a.id === workspace.accountId)?.onboarding;
  if (!onboarding) return null;
  if (onboarding.workspaceId === workspace.id && /^\/onboarding\/?$/.test(match[2] ?? "")) return null;
  return onboarding.workspaceId;
}
