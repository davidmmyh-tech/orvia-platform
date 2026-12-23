/**
 * `/support`, where the "support answered you" email leads (support-chat.md): it leaves word for
 * the Help panel to open and goes home, so the answer shows over the page the user lands on.
 */
import { createRoute, redirect } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { OPEN_HELP_KEY } from "./features/help/use-help";

const supportRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/support",
  beforeLoad: () => {
    try {
      window.sessionStorage.setItem(OPEN_HELP_KEY, "1");
    } catch {
      // Storage refused: the user lands home and opens Help themselves.
    }
    throw redirect({ to: "/" });
  },
});

export const supportRoutes = [supportRoute] as const;
