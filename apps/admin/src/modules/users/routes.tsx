import { createRoute, redirect, useNavigate } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { PendingSignupsPage } from "./features/pending-signups/pending-signups.page";
import { VerifySignupDialog } from "./features/verify-signup/verify-signup.dialog";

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

/** Staff admins verify a sign-up by hand (customer-accounts/sign-up-and-sign-in.md). Editors go to the CMS. */
const pendingSignupsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/users/pending",
  validateSearch: (search: Record<string, unknown>): { email?: string } => ({ email: typeof search.email === "string" ? search.email : undefined }),
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: PendingSignupsRoute,
});

export const usersRoutes = [pendingSignupsRoute] as const;
