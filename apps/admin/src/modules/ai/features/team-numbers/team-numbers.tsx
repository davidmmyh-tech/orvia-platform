import { Loader } from "@orvia/ui/app/loader";
import { StatCard } from "@orvia/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvia/ui/ui/card";
import { useQuery } from "@tanstack/react-query";
import { type RoleId, teamNumbersQuery } from "../../shared/team-numbers.service";

const n = (value: number) => value.toLocaleString("en");

/** The roles' names, by the id the API answers. */
const ROLE_NAMES: Record<RoleId, string> = {
  strategist: "Strategist",
  copywriter: "Copywriter",
  social: "Social manager",
  designer: "Designer",
};

/** Hiring, for staff (team-roles.md): how many workspaces hired a team, and each role. Counts only. */
export function TeamNumbers() {
  const numbers = useQuery(teamNumbersQuery);
  const data = numbers.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">The team's roles</h2>
        </CardTitle>
        <CardDescription>
          Owners and admins hire roles for a workspace. Hiring costs nothing and no package limits it. Open while the
          flag agents is on; off, the team page is hidden and hired roles stay saved.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {numbers.isPending && <Loader label="Reading the team numbers" />}
        {numbers.isError && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              The team numbers could not be read.
              <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {data && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label={`Workspaces with a team, of ${n(data.workspaces)}`} value={n(data.withTeam)} />
            {data.byRole.map(({ role, workspaces }) => (
              <StatCard key={role} label={`Hired the ${ROLE_NAMES[role]}`} value={n(workspaces)} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
