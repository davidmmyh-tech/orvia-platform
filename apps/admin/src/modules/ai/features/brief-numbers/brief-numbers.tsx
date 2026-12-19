import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { useQuery } from "@tanstack/react-query";
import { briefNumbersQuery } from "../../shared/brief-numbers.service";

const n = (value: number) => value.toLocaleString("en");

/**
 * Workspace preparation, for staff (workspace-brief.md): how many workspaces are prepared, and
 * how the shortcut did. Counts only: a brief's text is never shown here.
 */
export function BriefNumbers() {
  const numbers = useQuery(briefNumbersQuery);
  const data = numbers.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">Workspace preparation</h2>
        </CardTitle>
        <CardDescription>
          A workspace is prepared once its business, a product, its audience and its voice are saved. Open while the
          flag workspace_brief is on; off, the screen is hidden and saved briefs stay.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {numbers.isError && (
          <Alert variant="destructive">
            <AlertDescription>The preparation numbers could not be read. Reload to try again.</AlertDescription>
          </Alert>
        )}
        {data && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Workspaces prepared" value={n(data.prepared)} />
            <StatCard label="Started, not finished" value={n(data.started - data.prepared)} />
            <StatCard label="Not started" value={n(data.workspaces - data.started)} />
            <StatCard label={`Drafts used, ${data.days} days`} value={n(data.draftsUsed)} />
            <StatCard label={`Drafts with nothing usable, ${data.days} days`} value={n(data.draftsFailed)} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
