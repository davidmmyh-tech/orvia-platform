import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";
import type { ChosenPlan } from "@/lib/chosen-plan";

/** API calls for signing up and in. Hooks call these, never `api` directly. */

export type RegisterBody = components["schemas"]["RegisterDto"];
export type Locale = components["schemas"]["Locale"];

export async function register(body: RegisterBody): Promise<void> {
  unwrap(await api.POST("/v1/auth/register", { body }));
}

export async function resendVerification(email: string): Promise<void> {
  unwrap(await api.POST("/v1/auth/email-verification/resend", { body: { email } }));
}

/** Opens the verification link: signs in and returns the new workspace's id. */
export type Verified = components["schemas"]["VerifiedDto"];

/** Opens the link: the new workspace and account, and the plan chosen on the landing, if any. */
export async function verifyEmail(token: string): Promise<Verified> {
  return unwrap(await api.POST("/v1/auth/email-verification", { body: { token } }));
}

/** What a plan chosen on the landing comes to now. No sign-in; the API refuses what is not on sale. */
export async function quoteChosenPlan({ packageKey, period, workspaces, websites, creditBlocks }: ChosenPlan, signal?: AbortSignal): Promise<components["schemas"]["PackageQuoteDto"]> {
  return unwrap(await api.GET("/v1/packages/{key}/quote", { params: { path: { key: packageKey }, query: { period, workspaces, websites, creditBlocks } }, signal }));
}

export async function signIn(body: { email: string; password: string }): Promise<void> {
  unwrap(await api.POST("/v1/auth/login", { body }));
}

export async function requestPasswordReset(email: string, plan?: ChosenPlan): Promise<void> {
  unwrap(await api.POST("/v1/auth/password-reset", { body: { email, plan } }));
}

export async function resetPassword(body: { token: string; password: string }): Promise<void> {
  unwrap(await api.POST("/v1/auth/password-reset/confirm", { body }));
}

export async function confirmEmailChange(token: string): Promise<void> {
  unwrap(await api.POST("/v1/me/email/confirm", { body: { token } }));
}

export type InvitePreview = components["schemas"]["InvitePreviewDto"];
export type AcceptInviteBody = components["schemas"]["AcceptInviteDto"];

export async function previewInvite(token: string, signal?: AbortSignal): Promise<InvitePreview> {
  return unwrap(await api.POST("/v1/invites/preview", { body: { token }, signal }));
}

/** Joins the account; signs in unless already signed in as the invited user. Returns the workspace to open. */
export async function acceptInvite(body: AcceptInviteBody): Promise<string> {
  return unwrap(await api.POST("/v1/invites/accept", { body })).workspaceId;
}

export type RecoveryRequestBody = components["schemas"]["RequestRecoveryDto"];
export type RecoveryAnswers = components["schemas"]["RecoveryAnswersDto"];

/** Asks for account recovery: a confirm link goes to the new address. */
export async function requestRecovery(body: RecoveryRequestBody): Promise<void> {
  unwrap(await api.POST("/v1/auth/account-recovery", { body }));
}

/** Opens the recovery confirm link: the request goes to staff. */
export async function confirmRecovery(token: string): Promise<void> {
  unwrap(await api.POST("/v1/auth/account-recovery/confirm", { body: { token } }));
}
