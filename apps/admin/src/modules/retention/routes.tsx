/** The admin's retention page, `/retention` (data-retention.md). Admins only. */
import { createRoute, Link, redirect } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { DryRunRuleButton } from "./features/dry-run-rule/dry-run-rule.button";
import { RuleListPage } from "./features/rule-list/rule-list.page";
import { RunHistorySection } from "./features/run-history/run-history.section";

const retentionRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/retention",
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: () => (
    <RuleListPage
      action={(rule) => <DryRunRuleButton rule={rule} />}
      pauseLink={
        <Link to="/flags" className="font-semibold text-brand-text underline underline-offset-4">
          Pause or resume in feature flags
        </Link>
      }
    >
      <RunHistorySection />
    </RuleListPage>
  ),
});

export const retentionRoutes = [retentionRoute] as const;
