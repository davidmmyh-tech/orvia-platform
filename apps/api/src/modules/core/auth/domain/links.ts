import { Injectable } from "@nestjs/common";
import { AppConfig } from "@/config/app-config";

/** A plan chosen on the landing, as a link carries it on. Never a price. */
interface LinkPlan {
  packageKey: string;
  period: string;
  workspaces?: number;
  websites?: number;
  creditBlocks?: number;
}

/** The choice as the dashboard reads it from an address (its `lib/chosen-plan.ts`): extras not chosen are left out. */
function planQuery({ packageKey, period, workspaces, websites, creditBlocks }: LinkPlan): string {
  const query = new URLSearchParams({ plan: packageKey, period });
  for (const [name, count] of Object.entries({ workspaces, websites, blocks: creditBlocks })) if (count) query.set(name, String(count));
  return `?${query.toString()}`;
}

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
  /** `plan`: the person was on the way to paying for it, and goes on with it after (sign-up-and-sign-in.md). */
  resetPassword = (token: string, plan?: LinkPlan) => this.url(`/reset-password${plan ? planQuery(plan) : ""}`, token);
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
