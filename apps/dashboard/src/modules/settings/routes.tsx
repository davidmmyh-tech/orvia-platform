import { createRoute, useRouter } from "@tanstack/react-router";
import { signedInRoute, useMe } from "@/root-route";
import { ChangeEmailDialog } from "./features/change-email/change-email.dialog";
import { ChangePasswordDialog } from "./features/change-password/change-password.dialog";
import { ProfilePage } from "./features/profile/profile.page";
import { SignOutEverywhereCard } from "./features/sign-out-everywhere/sign-out-everywhere.card";

function ProfileRoute() {
  const router = useRouter();
  const me = useMe();
  return (
    <ProfilePage
      me={me}
      changeEmail={<ChangeEmailDialog />}
      changePassword={<ChangePasswordDialog />}
      signOutEverywhere={<SignOutEverywhereCard onSignedOut={() => void router.navigate({ to: "/sign-in", search: { redirect: undefined, notice: undefined } })} />}
    />
  );
}

const profileRoute = createRoute({ getParentRoute: () => signedInRoute, path: "/settings/profile", component: ProfileRoute });

export const settingsRoutes = [profileRoute] as const;
