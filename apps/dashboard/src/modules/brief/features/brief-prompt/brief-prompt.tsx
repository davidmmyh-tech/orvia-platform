import { Button } from "@orvistra/ui/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { REQUIRED_SECTIONS } from "../../shared/brief-options";
import { briefQuery } from "../../shared/brief-queries";

/**
 * On a workspace's home while its brief is not ready: where to prepare it. Nothing while the
 * brief loads, fails to load, or is ready.
 */
export function BriefPrompt({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const { data } = useQuery(briefQuery(workspaceId));
  if (!data || data.ready) return null;
  const done = REQUIRED_SECTIONS.filter((section) => data.done[section]).length;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>
            <h2 className="text-lg font-semibold">{t("brief.prompt.title")}</h2>
          </CardTitle>
          <CardDescription>
            {data.canEdit
              ? t("brief.prompt.body", { done, of: REQUIRED_SECTIONS.length })
              : t("brief.prompt.body.member")}
          </CardDescription>
        </div>
        <Button asChild variant={data.canEdit ? "default" : "outline"}>
          <Link to="/w/$workspaceId/brief" params={{ workspaceId }}>
            {t(data.canEdit ? "brief.prompt.open" : "brief.prompt.view")}
          </Link>
        </Button>
      </CardHeader>
    </Card>
  );
}
