import { Injectable } from "@nestjs/common";
import { AppConfig } from "@/config/app-config";

/**
 * Dashboard links in emails. Tokens go in the fragment (`#token=`), never the query string,
 * so they stay out of server logs and Referer headers.
 */
@Injectable()
export class DashboardLinks {
  constructor(private readonly config: AppConfig) {}

  private url(path: string, token?: string): string {
    const base = this.config.get("DASHBOARD_URL").replace(/\/+$/, "");
    return token ? `${base}${path}#token=${token}` : `${base}${path}`;
  }

  verifyEmail = (token: string) => this.url("/verify-email", token);
  resetPassword = (token: string) => this.url("/reset-password", token);
  confirmEmail = (token: string) => this.url("/confirm-email", token);
  signIn = () => this.url("/sign-in");
  forgotPassword = () => this.url("/forgot-password");
  invite = (token: string) => this.url("/invite", token);
  /** Account settings, where the owner's export waits to be downloaded. */
  accountExport = (accountId: string) => this.url(`/accounts/${accountId}/settings`);
  accountDeletion = (accountId: string) => this.url(`/accounts/${accountId}/deletion`);
  confirmRecovery = (token: string) => this.url("/recover-account/confirm", token);
  /** The Help panel, open on the user's last workspace, where staff's answer waits (support-chat.md). */
  support = () => this.url("/support");
  billing = (accountId: string) => this.url(`/accounts/${accountId}/billing`);
  receipt = (accountId: string, paymentId: string) => this.url(`/accounts/${accountId}/billing/payments/${paymentId}`);
  /** A store's custom design request (sites/custom-designs.md). */
  designRequest = (workspaceId: string, requestId: string) => this.url(`/w/${workspaceId}/website/design/${requestId}`);
}
