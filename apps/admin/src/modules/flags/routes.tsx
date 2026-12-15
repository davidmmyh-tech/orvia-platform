/** The admin's feature flags page, `/flags` (feature-flags-and-audit.md). Admins only. */
import { createRoute, redirect } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { FlagListPage } from "./features/flag-list/flag-list.page";
import { SetFlagSwitch } from "./features/set-flag/set-flag.switch";

const flagsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/flags",
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: () => <FlagListPage control={(flag) => <SetFlagSwitch flag={flag} />} />,
});

export const flagsRoutes = [flagsRoute] as const;
