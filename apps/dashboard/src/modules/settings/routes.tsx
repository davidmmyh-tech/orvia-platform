/**
 * The dashboard's settings page, `/settings/profile`: profile, password, email, accounts and deleting
 * the user.
 */
import { createRoute, useRouter } from "@tanstack/react-router";
import { signedInRoute, useMe } from "@/root-route";
import { ChangeEmailDialog } from "./features/change-email/change-email.dialog";
import { ChangePasswordDialog } from "./features/change-password/change-password.dialog";
import { DeleteUserCard } from "./features/delete-user/delete-user.card";
import { ProfilePage } from "./features/profile/profile.page";
import { StartAccountCard } from "./features/start-account/start-account.card";
import { ownsNoAccount } from "./features/start-account/start-account.schema";
import { SignOutEverywhereCard } from "./features/sign-out-everywhere/sign-out-everywhere.card";
import { YourAccountsCard } from "./features/your-accounts/your-accounts.card";

function ProfileRoute() {
  const router = useRouter();
  const me = useMe();
  const { start } = profileRoute.useSearch();
  return (
    <ProfilePage
      me={me}
      changeEmail={<ChangeEmailDialog />}
      changePassword={<ChangePasswordDialog />}
      accounts={
        <>
          {ownsNoAccount(me) && (
            <StartAccountCard
              startOpen={start === true}
              onStarted={(workspaceId) =>
                void router.navigate({ to: "/w/$workspaceId", params: { workspaceId } })
              }
            />
          )}
          <YourAccountsCard me={me} />
        </>
      }
      signOutEverywhere={
        <SignOutEverywhereCard
          onSignedOut={() =>
            void router.navigate({
              to: "/sign-in",
              search: { redirect: undefined, notice: undefined },
            })
          }
        />
      }
      deleteUser={
        <DeleteUserCard
          onDeleted={() =>
            void router.navigate({
              to: "/sign-in",
              search: { redirect: undefined, notice: "user-deleted" },
              replace: true,
            })
          }
          onScheduled={() => void router.navigate({ to: "/" })}
        />
      }
    />
  );
}

const profileRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/settings/profile",
  // `?start`: opened to start an account (the "No workspace yet" page links here).
  validateSearch: (search: Record<string, unknown>): { start?: true } =>
    search.start === true || search.start === "true" ? { start: true } : {},
  component: ProfileRoute,
});

export const settingsRoutes = [profileRoute] as const;
