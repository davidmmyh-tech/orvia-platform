/**
 * The dashboard's signed-out pages: sign-in, sign-up, the email links, the invite and account recovery
 * (sign-up-and-sign-in.md, Routes). A signed-in person is sent on.
 */
import { createRoute, redirect, useRouter } from "@tanstack/react-router";
import { queryClient } from "@/lib/api";
import { type ChosenPlan, type ChosenPlanSearch, chosenPlanSearch, readChosenPlan } from "@/lib/chosen-plan";
import { type Me, meQuery, safeRedirect } from "@/lib/session";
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

/**
 * Where a plan chosen on the landing goes on for someone signed in: customising their own account's
 * plan, straight to paying when it has none. In someone else's account the page says the owner
 * pays. Nothing with no account at all.
 */
function planWay(me: Me | null, chosen: ChosenPlan | undefined) {
  const account = me?.accounts.find((each) => each.role === "owner") ?? me?.accounts[0];
  if (!chosen || !account) return null;
  return {
    to: "/accounts/$accountId/billing/customize",
    params: { accountId: account.id },
    search: { ...chosenPlanSearch(chosen), ...(account.plan === "none" ? { pay: true as const } : {}) },
  } as const;
}

type SignInSearch = ChosenPlanSearch & { redirect?: string; notice?: SignInNotice };

function SignInRoute() {
  const router = useRouter();
  const { redirect: back, notice, ...search } = signInRoute.useSearch();
  const chosen = readChosenPlan(search);
  const onSignedIn = async () => {
    const way = chosen ? planWay(await queryClient.ensureQueryData(meQuery).catch(() => null), chosen) : null;
    if (way) void router.navigate({ ...way, replace: true });
    else router.history.replace(safeRedirect(back));
  };
  return <SignInPage notice={notice} chosen={chosen} onSignedIn={() => void onSignedIn()} />;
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
    ...chosenPlanSearch(readChosenPlan(search)),
  }),
  beforeLoad: async ({ search }) => {
    const me = await queryClient.ensureQueryData(meQuery).catch(() => null);
    if (!me) return;
    const way = planWay(me, readChosenPlan(search));
    throw way ? redirect(way) : redirect({ href: safeRedirect(search.redirect) });
  },
  component: SignInRoute,
});

function SignUpRoute() {
  return <SignUpPage chosen={readChosenPlan(signUpRoute.useSearch())} />;
}

/** `?plan=&period=`: a plan chosen on the landing. Signed in already, the person goes on with it. */
const signUpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-up",
  validateSearch: (search: Record<string, unknown>) => chosenPlanSearch(readChosenPlan(search)),
  beforeLoad: async ({ search }) => {
    const me = await queryClient.ensureQueryData(meQuery).catch(() => null);
    if (!me) return;
    const way = planWay(me, readChosenPlan(search));
    throw way ? redirect(way) : redirect({ href: "/" });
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
              to: "/accounts/$accountId/billing/customize",
              params: { accountId },
              search: { ...chosenPlanSearch(plan), pay: true },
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

function ForgotPasswordRoute() {
  return <ForgotPasswordPage chosen={readChosenPlan(forgotPasswordRoute.useSearch())} />;
}

/** A plan chosen on the landing goes along, through the email's link and back to signing in. */
const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  validateSearch: (search: Record<string, unknown>) => chosenPlanSearch(readChosenPlan(search)),
  beforeLoad: signedOutOnly("/settings/profile"),
  component: ForgotPasswordRoute,
});

function ResetPasswordRoute() {
  const router = useRouter();
  const chosen = readChosenPlan(resetPasswordRoute.useSearch());
  return (
    <ResetPasswordPage
      chosen={chosen}
      onDone={() =>
        void router.navigate({
          to: "/sign-in",
          search: { redirect: undefined, notice: "password-changed", ...chosenPlanSearch(chosen) },
          replace: true,
        })
      }
    />
  );
}

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  validateSearch: (search: Record<string, unknown>) => chosenPlanSearch(readChosenPlan(search)),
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
