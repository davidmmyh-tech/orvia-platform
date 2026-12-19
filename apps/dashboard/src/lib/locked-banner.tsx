import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useT } from "./i18n";
import type { Me } from "./session";

/**
 * Above every page of a locked workspace (billing/renewing-lines.md): the plan no longer covers
 * it, everything in it is kept and can be read, and nothing can be changed until it is unlocked.
 * The owner gets the way to billing; everyone else is told who can unlock it. Text from the
 * billing module's messages (`billing.banner.locked*`). UI only.
 */
export function LockedBanner({
  workspace,
  role,
}: {
  workspace: Me["workspaces"][number];
  role: Me["accounts"][number]["role"] | null;
}) {
  const { t } = useT();
  if (!workspace.locked) return null;
  return (
    <Alert variant="warning" className="mb-6">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {`${t("billing.banner.locked", { name: workspace.name })} ${t(role === "owner" ? "billing.banner.locked.owner" : "billing.banner.locked.other")}`}
        </span>
        {role === "owner" && (
          <Button asChild size="sm" variant="outline">
            <Link to="/accounts/$accountId/billing" params={{ accountId: workspace.accountId }}>
              {t("billing.banner.locked.open")}
            </Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
