/**
 * The admin's customer pages: pending sign-ups, accounts, recovery requests and email suppressions
 * (admin-views-bounces-and-recovery.md). Admins only.
 */
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { AccountBillingSection, AccountLimitsSection, AccountLinesSection, EndGivenPlanDialog, GivePlanPage } from "@/modules/billing";
import { AccountGrantsSection } from "@/modules/designs";
import { AccountOnboardingSection, OnboardingNumbers } from "@/modules/onboarding";
import { AccountWebsitesSection } from "@/modules/sites";
import { signedInRoute } from "@/root-route";
import { Button } from "@orvistra/ui/ui/button";
import { AccountDetailPage } from "./features/account-detail/account-detail.page";
import { AccountsPage } from "./features/accounts/accounts.page";
import { EmailSuppressionsPage } from "./features/email-suppressions/email-suppressions.page";
import { PendingSignupsPage } from "./features/pending-signups/pending-signups.page";
import { RecoveryDetailPage } from "./features/recovery-detail/recovery-detail.page";
import { RecoveryListPage } from "./features/recovery-list/recovery-list.page";
import { ApproveRecoveryDialog, LinkRecoveryDialog, RejectRecoveryDialog, UnlinkRecoveryButton } from "./features/review-recovery/review-recovery.dialogs";
import { DeleteAccountDialog } from "./features/delete-account/delete-account.dialog";
import { LiftSuspensionDialog, SuspendAccountDialog } from "./features/suspend-account/suspend-account.dialog";
import { RECOVERY_STATUS_LABELS } from "./shared/customer-labels";
import type { RecoveryStatus } from "./shared/users.service";
import { VerifySignupDialog } from "./features/verify-signup/verify-signup.dialog";

const linkClassName = "underline-offset-4 hover:underline";
const textSearch = (key: string) => (search: Record<string, unknown>) => ({ [key]: typeof search[key] === "string" ? (search[key] as string) : undefined });
/** Staff admins only: editors go to the CMS. The API checks again. */
const adminOnly = ({ context }: { context: { staff: { role: string } } }) => {
  if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
};

function PendingSignupsRoute() {
  const { email } = pendingSignupsRoute.useSearch();
  const navigate = useNavigate();
  return (
    <PendingSignupsPage
      email={email ?? ""}
      onSearch={(next) => void navigate({ to: "/users/pending", search: { email: next || undefined } })}
      action={(signup) => <VerifySignupDialog signup={signup} />}
    />
  );
}

/** Staff admins verify a sign-up by hand (customer-accounts/sign-up-and-sign-in.md). */
const pendingSignupsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/users/pending",
  validateSearch: textSearch("email") as (search: Record<string, unknown>) => { email?: string },
  beforeLoad: adminOnly,
  component: PendingSignupsRoute,
});

function AccountsRoute() {
  const { q } = accountsRoute.useSearch();
  const navigate = useNavigate();
  return (
    <div className="space-y-10">
      <AccountsPage
        q={q ?? ""}
        onSearch={(next) => void navigate({ to: "/accounts", search: { q: next || undefined } })}
        accountLink={(account, children) => (
          <Link to="/accounts/$accountId" params={{ accountId: account.id }} className={linkClassName}>
            {children}
          </Link>
        )}
      />
      <OnboardingNumbers />
    </div>
  );
}

/** Customer accounts and their numbers (customer-accounts/admin-views-bounces-and-recovery.md). */
const accountsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts",
  validateSearch: textSearch("q") as (search: Record<string, unknown>) => { q?: string },
  beforeLoad: adminOnly,
  component: AccountsRoute,
});

function AccountRoute() {
  const { accountId } = accountRoute.useParams();
  const navigate = useNavigate();
  return (
    <AccountDetailPage
      accountId={accountId}
      suspensionAction={(suspended) => (
        <div className="flex flex-wrap gap-2">
          {suspended ? <LiftSuspensionDialog accountId={accountId} /> : <SuspendAccountDialog accountId={accountId} />}
          <DeleteAccountDialog accountId={accountId} onDeleted={() => void navigate({ to: "/accounts", search: { q: undefined } })} />
        </div>
      )}
      billing={
        <div className="space-y-10">
          <AccountBillingSection
            accountId={accountId}
            endPlan={<EndGivenPlanDialog accountId={accountId} />}
            givePlan={
              <Button asChild size="sm">
                <Link to="/accounts/$accountId/give-plan" params={{ accountId }}>
                  Give a plan
                </Link>
              </Button>
            }
          />
          <AccountLinesSection accountId={accountId} />
          <AccountWebsitesSection accountId={accountId} />
          <AccountLimitsSection accountId={accountId} />
          <AccountOnboardingSection accountId={accountId} />
          <AccountGrantsSection accountId={accountId} />
        </div>
      }
    />
  );
}

const accountRoute = createRoute({ getParentRoute: () => signedInRoute, path: "/accounts/$accountId", beforeLoad: adminOnly, component: AccountRoute });

function GivePlanRoute() {
  const { accountId } = givePlanRoute.useParams();
  const navigate = useNavigate();
  return (
    <GivePlanPage
      accountId={accountId}
      back={
        <Link to="/accounts/$accountId" params={{ accountId }} className={linkClassName}>
          Back to the account
        </Link>
      }
      onGiven={() => void navigate({ to: "/accounts/$accountId", params: { accountId } })}
    />
  );
}

/** Staff give the account a plan, free (billing/given-plans.md). */
const givePlanRoute = createRoute({ getParentRoute: () => signedInRoute, path: "/accounts/$accountId/give-plan", beforeLoad: adminOnly, component: GivePlanRoute });

function RecoveryListRoute() {
  const { status } = recoveryListRoute.useSearch();
  const navigate = useNavigate();
  return (
    <RecoveryListPage
      status={status}
      onStatus={(next) => void navigate({ to: "/recovery", search: { status: next } })}
      requestLink={(request, children) => (
        <Link to="/recovery/$requestId" params={{ requestId: request.id }} className={linkClassName}>
          {children}
        </Link>
      )}
    />
  );
}

/** Every staff member reads recovery requests; only admins act on them. */
const recoveryListRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/recovery",
  validateSearch: (search: Record<string, unknown>): { status?: RecoveryStatus } => ({
    status: typeof search.status === "string" && search.status in RECOVERY_STATUS_LABELS ? (search.status as RecoveryStatus) : undefined,
  }),
  component: RecoveryListRoute,
});

function RecoveryRoute() {
  const { requestId } = recoveryRoute.useParams();
  const { staff } = recoveryRoute.useRouteContext();
  return (
    <RecoveryDetailPage
      requestId={requestId}
      actions={
        staff.role === "admin"
          ? (request) => (
              <>
                {request.status === "waiting" && <LinkRecoveryDialog request={request} />}
                {request.status === "linked" && <ApproveRecoveryDialog request={request} ownerName={request.account?.members[0]?.name ?? "The owner"} />}
                {request.status === "linked" && <UnlinkRecoveryButton request={request} />}
                {(request.status === "waiting" || request.status === "linked") && <RejectRecoveryDialog request={request} />}
              </>
            )
          : undefined
      }
    />
  );
}

const recoveryRoute = createRoute({ getParentRoute: () => signedInRoute, path: "/recovery/$requestId", component: RecoveryRoute });

function SuppressionsRoute() {
  const { email } = suppressionsRoute.useSearch();
  const navigate = useNavigate();
  return <EmailSuppressionsPage email={email ?? ""} onSearch={(next) => void navigate({ to: "/emails/suppressions", search: { email: next || undefined } })} />;
}

const suppressionsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/emails/suppressions",
  validateSearch: textSearch("email") as (search: Record<string, unknown>) => { email?: string },
  beforeLoad: adminOnly,
  component: SuppressionsRoute,
});

export const usersRoutes = [pendingSignupsRoute, accountsRoute, accountRoute, givePlanRoute, recoveryListRoute, recoveryRoute, suppressionsRoute] as const;
