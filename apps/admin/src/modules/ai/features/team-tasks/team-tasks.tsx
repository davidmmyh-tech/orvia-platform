import { errorText } from "@/lib/error-text";
import { Loader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { RefreshCw, RotateCw } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { RoleId, TaskError, TaskStatus, TeamTask } from "../../shared/team-tasks.service";
import { useTeamTasks } from "./use-team-tasks";

const n = (value: number) => value.toLocaleString("en");
const time = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const ROLE_NAMES: Record<RoleId, string> = { chat: "Team chat", social: "Social manager", designer: "Designer", video: "Videographer", product: "Product designer", store: "Store manager", web: "Web designer" };
/** A role's name. One the API answers before this page has a name for it is shown by its id, never as an empty place. */
const roleName = (role: string): string => (ROLE_NAMES as Record<string, string | undefined>)[role] ?? role;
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
  ai_video_closed: "Paused: the flag ai_video is off",
  brief_incomplete: "Paused: the workspace's brief is not complete",
  photo_missing: "The pictures it starts from were deleted before it ran, or a plan's video was given none",
  photo_mismatch: "The photo did not show the product asked for: nothing was drawn",
  picture_has_face: "A picture showed a person's face, as the Videographer read it: no video was made",
  failed: "The model gave nothing usable",
};

/** What the row is here for: stuck (its worker died or lost it), failed, or paused in the queue. */
function State({ task }: { task: TeamTask }) {
  if (task.stuck) return <Badge variant="bad">Stuck</Badge>;
  return <Badge variant={task.status === "failed" ? "bad" : "warn"}>{task.status === "failed" ? "Failed" : "Paused"}</Badge>;
}

/**
 * The team's tasks, for staff (plan-and-tasks.md): how many are in each status, each role's work
 * and what it used (team-roles.md, The registry), and the failed, stuck and paused tasks with a way to run one again or cancel it.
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
              <h3 className="font-semibold">By role, {data.roleDays} days</h3>
              <p className="text-[13px] text-muted-foreground">
                Every AI call is recorded with the role it was for, so work that is not a task is counted: the Team chat answers in every chat and writes each campaign's plan. Credits are split by the
                kind of work.
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role</TableHead>
                    <TableHead>Tasks given</TableHead>
                    <TableHead>AI calls</TableHead>
                    <TableHead>Credits used</TableHead>
                    <TableHead>In chat</TableHead>
                    <TableHead>On plans</TableHead>
                    <TableHead>In talks</TableHead>
                    <TableHead>On tasks</TableHead>
                    <TableHead>On sites</TableHead>
                    <TableHead>On products</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.byRole.map((row) => (
                    <TableRow key={row.role}>
                      <TableRowHeader>{roleName(row.role)}</TableRowHeader>
                      <TableCell>{n(row.tasks)}</TableCell>
                      <TableCell>{n(row.calls)}</TableCell>
                      <TableCell className="font-semibold">{n(row.credits)}</TableCell>
                      <TableCell>{n(row.chatCredits)}</TableCell>
                      <TableCell>{n(row.planCredits)}</TableCell>
                      <TableCell>{n(row.talkCredits)}</TableCell>
                      <TableCell>{n(row.taskCredits)}</TableCell>
                      <TableCell>{n(row.siteCredits)}</TableCell>
                      <TableCell>{n(row.catalogCredits)}</TableCell>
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
                    const name = `${roleName(task.role)} task of ${task.workspaceName}`;
                    return (
                      <TableRow key={task.id}>
                        <TableRowHeader>
                          <span className="block">{task.workspaceName}</span>
                          {accountLink(task.accountId)}
                        </TableRowHeader>
                        <TableCell>{roleName(task.role)}</TableCell>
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
                {cancelling && `The ${roleName(cancelling.role)} task of ${cancelling.workspaceName} is cancelled, and so are the tasks waiting for it. `}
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
