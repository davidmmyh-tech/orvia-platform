import { createRoute, redirect } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { AiSettingsPage } from "./features/ai-settings/ai-settings.page";

const aiRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/ai",
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: AiSettingsPage,
});

export const aiRoutes = [aiRoute] as const;
