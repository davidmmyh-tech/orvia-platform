import { errorText } from "@/lib/error-text";
import { Loader } from "@orvia/ui/app/loader";
import { StatCard } from "@orvia/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvia/ui/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvia/ui/ui/dialog";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvia/ui/ui/table";
import { RefreshCw, RotateCw } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { RoleId } from "../../shared/team-numbers.service";
import type { TaskError, TaskStatus, TeamTask } from "../../shared/team-tasks.service";
import { useTeamTasks } from "./use-team-tasks";

const n = (value: number) => value.toLocaleString("en");
const time = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const ROLE_NAMES: Record<RoleId, string> = { strategist: "Strategist", copywriter: "Copywriter", social: "Social manager", designer: "Designer" };
const STATUS: Record<TaskStatus, string> = {
  queued: "Queued",
  waiting: "Waiting",
  working: "Working",
  in_review: "Needs review",
  approved: "Approved",
  changes_requested: "Changes requested",
  failed: "Failed",
  cancelled: "Cancelled",
};
/** What a task's error key means, for staff. */
const WHY: Record<TaskError, string> = {
  credits_exhausted: "Paused: the account's credits ran out",
  plan_required: "Paused: the account has no active plan",
  ai_unavailable: "Paused: AI is unavailable (provider, prices, daily cap or balance)",
  ai_media_closed: "Paused: the flag ai_media is off",
  brief_incomplete: "Paused: the workspace's brief is not complete",
  role_not_hired: "The role was let go",
  failed: "The model gave nothing usable",
};

/** What the row is here for: stuck (its worker died or lost it), failed, or paused in the queue. */
function State({ task }: { task: TeamTask }) {
  if (task.stuck) return <Badge variant="bad">Stuck</Badge>;
  return <Badge variant={task.status === "failed" ? "bad" : "warn"}>{task.status === "failed" ? "Failed" : "Paused"}</Badge>;
}

/**
 * The team's tasks, for staff (plan-and-tasks.md): how many are in each status, what each role's
 * tasks used, and the failed, stuck and paused tasks with a way to run one again or cancel it.
 * Never a task's text. UI only; see useTeamTasks.
 */
export function TeamTasks({ accountLink }: { accountLink: (accountId: string) => ReactNode }) {
  const { tasks, retrying, retry, cancel, retryError } = useTeamTasks();
  const [cancelling, setCancelling] = useState<TeamTask | null>(null);
  const data = tasks.data;
  const closeCancel = () => {
    if (cancel.isPending) return;
    cancel.reset();
    setCancelling(null);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">The team's tasks</h2>
        </CardTitle>
        <CardDescription>
          An approved plan's tasks run in the worker, one at a time per workspace. Turning the flag agents off stops new
          tasks from starting; a task already working finishes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {tasks.isPending && <Loader label="Reading the tasks" />}
        {tasks.isError && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              The tasks could not be read.
              <Button variant="outline" size="sm" onClick={() => void tasks.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard label={`Stuck (working over ${String(data.stuckMinutes)} minutes)`} value={n(data.stuck)} />
              {data.byStatus.map(({ status, tasks: count }) => (
                <StatCard key={status} label={STATUS[status]} value={n(count)} />
              ))}
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold">By role</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role</TableHead>
                    <TableHead>Tasks</TableHead>
                    <TableHead>Credits used</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.byRole.map((row) => (
                    <TableRow key={row.role}>
                      <TableRowHeader>{ROLE_NAMES[row.role]}</TableRowHeader>
                      <TableCell>{n(row.tasks)}</TableCell>
                      <TableCell>{n(row.credits)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Tasks that need someone</h3>
                <Button variant="outline" size="sm" loading={tasks.isFetching} onClick={() => void tasks.refetch()}>
                  <RefreshCw aria-hidden />
                  Refresh
                </Button>
              </div>
              {retryError != null && (
                <Alert variant="destructive">
                  <AlertDescription>{errorText(retryError)}</AlertDescription>
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Workspace</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Why</TableHead>
                    <TableHead>Last change</TableHead>
                    <TableHead>Credits</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.attention.length === 0 && <TableEmpty colSpan={7} title="No task is failed, stuck or paused." />}
                  {data.attention.map((task) => {
                    const name = `${ROLE_NAMES[task.role]} task of ${task.workspaceName}`;
                    return (
                      <TableRow key={task.id}>
                        <TableRowHeader>
                          <span className="block">{task.workspaceName}</span>
                          {accountLink(task.accountId)}
                        </TableRowHeader>
                        <TableCell>{ROLE_NAMES[task.role]}</TableCell>
                        <TableCell>
                          <State task={task} />
                        </TableCell>
                        <TableCell>{task.stuck ? "Its worker died or lost it" : task.error ? WHY[task.error] : "Unknown"}</TableCell>
                        <TableCell>{time.format(new Date(task.updatedAt))}</TableCell>
                        <TableCell>{n(task.credits)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-2">
                            {(task.stuck || task.status === "failed") && (
                              <Button variant="outline" size="sm" loading={retrying === task.id} disabled={retrying !== null && retrying !== task.id} aria-label={`Run again: ${name}`} onClick={() => retry(task.id)}>
                                <RotateCw aria-hidden />
                                Run again
                              </Button>
                            )}
                            <Button variant="outline" size="sm" disabled={retrying !== null} aria-label={`Cancel: ${name}`} onClick={() => setCancelling(task)}>
                              Cancel
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        <Dialog open={cancelling !== null} onOpenChange={(open) => !open && closeCancel()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel this task?</DialogTitle>
              <DialogDescription>
                {cancelling && `The ${ROLE_NAMES[cancelling.role]} task of ${cancelling.workspaceName} is cancelled, and so are the tasks waiting for it. `}
                It cannot be started again. Credits it already used are not given back.
              </DialogDescription>
            </DialogHeader>
            {cancel.error != null && (
              <Alert variant="destructive">
                <AlertDescription>{errorText(cancel.error)}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button variant="outline" disabled={cancel.isPending} onClick={closeCancel}>
                Keep it
              </Button>
              <Button
                variant="destructive"
                loading={cancel.isPending}
                onClick={() =>
                  cancelling &&
                  cancel.mutate(cancelling.id, {
                    onSuccess: () => setCancelling(null),
                  })
                }
              >
                Cancel the task
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
