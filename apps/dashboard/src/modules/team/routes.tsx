import { createRoute, redirect } from "@tanstack/react-router";
import { ROLE_IDS } from "@/lib/roles/role-ids";
import type { RoleId } from "./shared/team.service";
import { TasksPage } from "./features/tasks/tasks.page";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute, useMe } from "@/root-route";
import { RoleHistoryPage } from "./features/history/role-history.page";
import { PlanPage } from "./features/plan/plan.page";
import { RoomPage } from "./features/room/room.page";
import { ProductPage } from "./features/product/product.page";
import { VideoPage } from "./features/video/video.page";
import { SkillsPage } from "./features/skills/skills.page";
import { workspaceLeftBytes } from "@/lib/limits";

/**
 * Your team (team-roles.md, Routes): the team room, edge to edge in the shell. A workspace the
 * user cannot open sends them home. With `agents` off, the page says so in place of the room.
 */
const teamRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function TeamRoute() {
    const { workspaceId } = teamRoute.useParams();
    const me = useMe();
    const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
    const role = me.accounts.find((a) => a.id === accountId)?.role;
    return (
      // The shell gives an edge-to-edge page no padding: the notice brings its own.
      <div className="flex min-h-0 flex-1 flex-col [&>[role=alert]]:mx-6 [&>[role=alert]]:mt-7 lg:[&>[role=alert]]:mx-8">
        <FlagClosed flag="agents">
          <RoomPage key={workspaceId} workspaceId={workspaceId} manages={role === "owner" || role === "admin"} />
        </FlagClosed>
      </div>
    );
  },
});


/** The product studio (team-roles.md, The product studio): asking the Product designer for a 3D model and reviewing what it made, behind the same flag. */
const productRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team/product",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function ProductRoute() {
    const { workspaceId } = productRoute.useParams();
    const me = useMe();
    return (
      <FlagClosed flag="agents">
        <ProductPage key={workspaceId} workspaceId={workspaceId} leftBytes={workspaceLeftBytes(me, workspaceId)} />
      </FlagClosed>
    );
  },
});

/** The video studio (videos.md, Pages): asking the Videographer for a video and reviewing what it made, behind the same flag; with `ai_video` off the form says so and the videos made stay. */
const videoRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team/video",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function VideoRoute() {
    const { workspaceId } = videoRoute.useParams();
    const me = useMe();
    return (
      <FlagClosed flag="agents">
        <VideoPage key={workspaceId} workspaceId={workspaceId} leftBytes={workspaceLeftBytes(me, workspaceId)} />
      </FlagClosed>
    );
  },
});

/** One role's work history (team-roles.md, Routes): every task it was given, behind the same flag. */
const historyRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team/$roleId/work",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function HistoryRoute() {
    const { workspaceId, roleId } = historyRoute.useParams();
    return (
      <FlagClosed flag="agents">
        <RoleHistoryPage key={`${workspaceId}:${roleId}`} workspaceId={workspaceId} roleId={roleId} />
      </FlagClosed>
    );
  },
});

/** Every task of the team (plan-and-tasks.md, Tasks), behind the same flag. The filters are in the address. */
const GROUPS = ["needs_you", "working", "done"] as const;
const tasksRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team/tasks",
  validateSearch: (search: Record<string, unknown>): { group?: (typeof GROUPS)[number]; role?: RoleId } => ({
    ...(GROUPS.includes(search.group as never) ? { group: search.group as (typeof GROUPS)[number] } : {}),
    ...(typeof search.role === "string" && (ROLE_IDS as readonly string[]).includes(search.role) ? { role: search.role as RoleId } : {}),
  }),
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function TasksRoute() {
    const { workspaceId } = tasksRoute.useParams();
    const { group, role } = tasksRoute.useSearch();
    const navigate = tasksRoute.useNavigate();
    return (
      <FlagClosed flag="agents">
        <TasksPage key={workspaceId} workspaceId={workspaceId} group={group} role={role} onFilter={(next) => void navigate({ search: next, replace: true })} />
      </FlagClosed>
    );
  },
});

/** A campaign's plan (plan-and-tasks.md, Routes), behind the same flag. */
const planRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/campaigns/$campaignId/plan",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function PlanRoute() {
    const { workspaceId, campaignId } = planRoute.useParams();
    const me = useMe();
    const account = me.accounts.find((a) => a.id === me.workspaces.find((w) => w.id === workspaceId)?.accountId);
    return (
      <FlagClosed flag="agents">
        <PlanPage key={campaignId} workspaceId={workspaceId} campaignId={campaignId} account={account} leftBytes={workspaceLeftBytes(me, workspaceId)} />
      </FlagClosed>
    );
  },
});

/** The workspace's own skills (skills.md, Routes), behind the same flag. */
const skillsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/team/skills",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function SkillsRoute() {
    const { workspaceId } = skillsRoute.useParams();
    return (
      <FlagClosed flag="agents">
        <SkillsPage key={workspaceId} workspaceId={workspaceId} />
      </FlagClosed>
    );
  },
});

export const teamRoutes = [teamRoute, productRoute, videoRoute, skillsRoute, tasksRoute, historyRoute, planRoute] as const;
