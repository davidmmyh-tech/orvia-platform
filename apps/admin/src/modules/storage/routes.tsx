import { createRoute, Link, redirect } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { StoragePage } from "./features/storage-overview/storage.page";
import { StorageSettingsCard } from "./features/storage-settings/storage-settings.card";

/** File storage for staff admins (files-and-storage.md, Admin). */
const storageRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/storage",
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: () => (
    <StoragePage
      settings={<StorageSettingsCard />}
      accountLink={(accountId) => (
        <Link to="/accounts/$accountId" params={{ accountId }} className="font-semibold text-brand-text underline underline-offset-4">
          Open account
        </Link>
      )}
    />
  ),
});

export const storageRoutes = [storageRoute] as const;
