/**
 * The dashboard's signed-out pages: sign-in, sign-up, the email links, the invite and account recovery
 * (sign-up-and-sign-in.md, Routes). A signed-in person is sent on.
 */
import { createRoute, redirect, useRouter } from "@tanstack/react-router";
import { queryClient } from "@/lib/api";
import { chosenPlanSearch, readChosenPlan } from "@/lib/chosen-plan";
import { meQuery, safeRedirect } from "@/lib/session";
import { rootRoute } from "@/root-route";
import { AcceptInvitePage } from "./features/accept-invite/accept-invite.page";
import { ConfirmEmailPage } from "./features/confirm-email/confirm-email.page";
import { ForgotPasswordPage } from "./features/forgot-password/forgot-password.page";
import { RecoverAccountPage } from "./features/recover-account/recover-account.page";
import { RecoverConfirmPage } from "./features/recover-account/recover-confirm.page";
import { ResetPasswordPage } from "./features/reset-password/reset-password.page";
import { type SignInNotice, SignInPage } from "./features/sign-in/sign-in.page";
import { SignUpPage } from "./features/sign-up/sign-up.page";
import { VerifyEmailPage } from "./features/verify-email/verify-email.page";

/** Signed in already: go on to `to`. If the API cannot answer, show the page; its form will say why. */
const signedOutOnly = (to: string) => async () => {
  const me = await queryClient.ensureQueryData(meQuery).catch(() => null);
  if (me) throw redirect({ href: to });
};

type SignInSearch = { redirect?: string; notice?: SignInNotice };

function SignInRoute() {
  const router = useRouter();
  const { redirect: back, notice } = signInRoute.useSearch();
  return (
    <SignInPage notice={notice} onSignedIn={() => router.history.replace(safeRedirect(back))} />
  );
}

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    notice:
      search.notice === "password-changed" || search.notice === "user-deleted"
        ? search.notice
        : undefined,
  }),
  beforeLoad: ({ search }) => signedOutOnly(safeRedirect(search.redirect))(),
  component: SignInRoute,
});

function SignUpRoute() {
  return <SignUpPage chosen={readChosenPlan(signUpRoute.useSearch())} />;
}

/** `?plan=&period=`: a package chosen on the landing. Signed in already, it opens on the owner's own plans. */
const signUpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-up",
  validateSearch: (search: Record<string, unknown>) => chosenPlanSearch(readChosenPlan(search)),
  beforeLoad: async ({ search }) => {
    const me = await queryClient.ensureQueryData(meQuery).catch(() => null);
    if (!me) return;
    const chosen = readChosenPlan(search);
    const own = me.accounts.find((account) => account.role === "owner");
    if (chosen && own)
      throw redirect({
        to: "/accounts/$accountId/billing/plans",
        params: { accountId: own.id },
        search: chosenPlanSearch(chosen),
      });
    throw redirect({ href: "/" });
  },
  component: SignUpRoute,
});

function VerifyEmailRoute() {
  const router = useRouter();
  return (
    <VerifyEmailPage
      onVerified={({ workspaceId, accountId, plan }) =>
        void (plan
          ? router.navigate({
              to: "/accounts/$accountId/billing/plans",
              params: { accountId },
              search: chosenPlanSearch(plan),
              replace: true,
            })
          : router.navigate({ to: "/w/$workspaceId", params: { workspaceId }, replace: true }))
      }
    />
  );
}

/** Anyone: opening the link signs in, whoever was signed in before. */
const verifyEmailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/verify-email",
  component: VerifyEmailRoute,
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  beforeLoad: signedOutOnly("/settings/profile"),
  component: ForgotPasswordPage,
});

function ResetPasswordRoute() {
  const router = useRouter();
  return (
    <ResetPasswordPage
      onDone={() =>
        void router.navigate({
          to: "/sign-in",
          search: { redirect: undefined, notice: "password-changed" },
          replace: true,
        })
      }
    />
  );
}

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: ResetPasswordRoute,
});

const confirmEmailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/confirm-email",
  component: ConfirmEmailPage,
});

function AcceptInviteRoute() {
  const router = useRouter();
  return (
    <AcceptInvitePage
      onJoined={(workspaceId) =>
        void router.navigate({ to: "/w/$workspaceId", params: { workspaceId }, replace: true })
      }
    />
  );
}

/** Anyone: the page itself handles signed in, signed out and signed in as someone else (members-and-workspaces.md). */
const acceptInviteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/invite",
  component: AcceptInviteRoute,
});

/** Lost owner recovery (admin-views-bounces-and-recovery.md): signed out only, the person has no sign-in left. */
const recoverAccountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/recover-account",
  beforeLoad: signedOutOnly("/"),
  component: RecoverAccountPage,
});

/** Anyone: the link comes from the new address. */
const recoverConfirmRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/recover-account/confirm",
  component: RecoverConfirmPage,
});

export const authRoutes = [
  signInRoute,
  signUpRoute,
  verifyEmailRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  confirmEmailRoute,
  acceptInviteRoute,
  recoverAccountRoute,
  recoverConfirmRoute,
] as const;
