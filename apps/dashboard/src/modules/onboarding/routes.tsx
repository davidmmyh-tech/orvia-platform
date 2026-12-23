/** A new account's onboarding, at `/w/$workspaceId/onboarding` (docs/features/onboarding.md, Routes). */
import { createRoute, redirect } from "@tanstack/react-router";
import { workspaceLeftBytes } from "@/lib/limits";
import { BrandPage } from "@/modules/brand";
import { PreparePage } from "@/modules/brief";
import { StorePage } from "@/modules/site";
import { signedInRoute, useMe } from "@/root-route";
import { OnboardingPage } from "./features/onboarding/onboarding.page";
import { readStep, stepToShow } from "./features/onboarding/onboarding.schema";

/**
 * Open only while the API answers the workspace's account onboarding; then it leads to the
 * workspace (the Team lead's chat). Every other page of the account's workspaces leads here
 * (`onboardingHold`, in the signed-in route).
 */
const onboardingRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/onboarding",
  validateSearch: (search: Record<string, unknown>) => ({ step: readStep(search.step) }),
  beforeLoad: ({ context, params }) => {
    const workspace = context.me.workspaces.find((w) => w.id === params.workspaceId);
    if (!workspace) throw redirect({ to: "/" });
    const account = context.me.accounts.find((a) => a.id === workspace.accountId);
    if (!account?.onboarding) throw redirect({ to: "/w/$workspaceId", params });
    return { workspace, account };
  },
  component: function OnboardingRoute() {
    const { workspaceId } = onboardingRoute.useParams();
    const { step } = onboardingRoute.useSearch();
    const { workspace, account } = onboardingRoute.useRouteContext();
    const navigate = onboardingRoute.useNavigate();
    const me = useMe();
    // The steps as the API answers them now: they change as the person works.
    const onboarding = me.accounts.find((a) => a.id === account.id)?.onboarding ?? account.onboarding!;
    return (
      <OnboardingPage
        key={workspaceId}
        accountId={account.id}
        workspaceId={workspaceId}
        workspaceName={workspace.name}
        onboarding={onboarding}
        shown={stepToShow(onboarding, step)}
        onGo={(next) => void navigate({ search: { step: next === "done" ? undefined : next } })}
        onFinished={() => void navigate({ to: "/w/$workspaceId", params: { workspaceId }, search: {}, replace: true })}
        steps={{
          brief: <PreparePage workspaceId={workspaceId} />,
          brand: <BrandPage workspaceId={workspaceId} leftBytes={workspaceLeftBytes(me, workspaceId)} />,
          store: <StorePage workspaceId={workspaceId} />,
        }}
      />
    );
  },
});

export const onboardingRoutes = [onboardingRoute] as const;
