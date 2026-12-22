import { agents } from "@orvistra/brand";
import { AutoApproveSwitch } from "./auto-approve-switch";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader, PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Box, FolderOpen, History, MessageCircle, Package, PanelsTopLeft } from "lucide-react";
import { Component, lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { RoleTasks, useRoleTasksText } from "../../shared/role-tasks";
import { teamQuery } from "../../shared/team-queries";
import type { RoleId, TeamRole } from "../../shared/team.service";
import { can } from "../../shared/use-team-role";
import type { RoomColors } from "./room-scene";
import { RoleTalkDialog } from "./role-talk.dialog";
import { RoleWorkDialog } from "./role-work.dialog";

/**
 * The pages this app has for a role that is asked for work directly (`direct_work`). Which roles
 * are asked that way is the API's to say; which of them has a page here is this app's.
 */
const STUDIOS: Partial<Record<RoleId, "/w/$workspaceId/team/product">> = { product: "/w/$workspaceId/team/product" };

/** Three.js is large: it is fetched only when the room is opened. */
const RoomScene = lazy(() => import("./room-scene"));

/** Whether this browser can draw the room. */
const canDraw = () => typeof window !== "undefined" && typeof WebGL2RenderingContext !== "undefined";

/** The theme's colours as the room uses them; read again when the theme is switched. */
function useRoomColors(): RoomColors {
  const read = (): RoomColors => {
    const style = getComputedStyle(document.documentElement);
    const of = (name: string) => style.getPropertyValue(name).trim();
    return { floor: of("--muted"), wall: of("--background"), desk: of("--card"), legs: of("--border"), screen: of("--foreground") };
  };
  const [colors, setColors] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setColors(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    return () => observer.disconnect();
  }, []);
  return colors;
}

function useReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  // Not every environment that renders the page can ask (a test's has no media queries).
  const ask = () => (typeof window.matchMedia === "function" ? window.matchMedia(query) : null);
  const [reduced, setReduced] = useState(() => ask()?.matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const change = () => setReduced(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return reduced;
}

/** If drawing fails (a lost graphics context, a blocked driver), the plain room takes its place. */
class DrawBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type Doing = { roleId: TeamRole["id"]; what: "choose" | "talk" | "work" };

/**
 * Your team as a room (team-roles.md, The room): the page is the room, edge to edge, with the
 * people on the team at their desks and walking. Choosing a person offers what can be done with
 * them: talk to them, see and review their work, and open their work history. The Product
 * designer's work is a page of its own, the product studio. Every person has a name tag that is
 * a real button; where 3D cannot be drawn the same buttons stand as a plain list. UI only.
 */
export function RoomPage({ workspaceId, manages }: { workspaceId: string; /** The owner or an admin: they switch a role's auto-approve. */ manages: boolean }) {
  const { t } = useT();
  const team = useQuery(teamQuery(workspaceId));
  const colors = useRoomColors();
  const still = useReducedMotion();
  const [doing, setDoing] = useState<Doing | null>(null);
  const tasksText = useRoleTasksText();

  if (team.isPending) return <PageLoader />;
  if (team.isError) {
    return (
      <div className="px-6 pt-7 lg:px-8">
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t("team.loadFailed")}
            <Button variant="outline" size="sm" onClick={() => void team.refetch()}>
              {t("team.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const { roles } = team.data;
  const chosen = doing ? (roles.find((role) => role.id === doing.roleId) ?? null) : null;
  /** The page where the chosen role is asked for work directly, when it is asked that way and has one. */
  const studio = chosen && can(chosen, "direct_work") ? STUDIOS[chosen.id] : undefined;
  /** A role asked from the site's editor (`draft_site`): its work is the store's site, and the tasks a plan gives it. */
  const draftsSite = can(chosen ?? undefined, "draft_site");
  /** A role asked from the products pages (`draft_product`) has no tasks: its work is the store's products. */
  const draftsProduct = can(chosen ?? undefined, "draft_product");
  /** Its work is on another page, so this window offers the way there first. */
  const elsewhere = draftsSite || draftsProduct;
  /** Work of its own to review and look back on: every role's but one that is only asked from another page. */
  const hasWork = !elsewhere || can(chosen ?? undefined, "plan_tasks");
  const choose = (roleId: string) => setDoing({ roleId: roleId as TeamRole["id"], what: "choose" });
  const shown = roles.map((role) => {
    const name = t(`roles.${role.id}.name`);
    return {
      id: role.id,
      name,
      // What a screen reader hears: the role, then where its tasks are.
      label: [t("team.room.open", { role: name }), tasksText(role.tasks)].filter(Boolean).join(": "),
      tasks: role.tasks,
      working: role.tasks.working > 0,
      status: <RoleTasks tasks={role.tasks} />,
      color: agents.find((agent) => agent.id === role.id)?.color ?? colors.screen,
    };
  });
  const plain = (
    <ul className="relative grid content-start gap-3 overflow-y-auto p-6 pt-24 sm:grid-cols-2 lg:px-8">
      {shown.map((role) => (
        <li key={role.id}>
          <Button variant="outline" size="lg" aria-label={role.label} onClick={() => choose(role.id)} className="h-auto w-full justify-start gap-3 py-3 text-start">
            <AgentAvatar id={role.id} size={36} />
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block">{role.name}</span>
              <RoleTasks tasks={role.tasks} />
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-label={t("team.room.label")} className="relative flex min-h-0 flex-1 flex-col bg-background">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 space-y-1 px-6 pt-6 lg:px-8">
        <h1 className="text-2xl font-semibold">{t("team.title")}</h1>
        <p className="max-w-xl text-muted-foreground">{t("team.room.hint")}</p>
      </header>

      {canDraw() ? (
        <DrawBoundary fallback={plain}>
          {/* The scene is laid out left to right in every language: it is a picture, not text. */}
          <div dir="ltr" className="relative min-h-0 flex-1 overflow-hidden">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center">
                  <Loader label={t("team.room.loading")} />
                </div>
              }
            >
              <RoomScene roles={shown} colors={colors} still={still} onOpen={choose} />
            </Suspense>
          </div>
        </DrawBoundary>
      ) : (
        plain
      )}

      <Dialog open={doing?.what === "choose" && chosen !== null} onOpenChange={(open) => !open && setDoing(null)}>
        {chosen && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <AgentAvatar id={chosen.id} size={44} />
                <div className="min-w-0 space-y-1 text-start">
                  <DialogTitle>{t(`roles.${chosen.id}.name`)}</DialogTitle>
                </div>
              </div>
              <DialogDescription className="text-start">{t(`roles.${chosen.id}.summary`)}</DialogDescription>
              <RoleTasks tasks={chosen.tasks} />
            </DialogHeader>
            <div className="grid gap-2">
              {draftsSite && (
                <Button asChild size="lg" className="justify-start">
                  <Link to="/w/$workspaceId/website/editor" params={{ workspaceId }}>
                    <PanelsTopLeft aria-hidden />
                    {t("team.room.siteEditor")}
                  </Link>
                </Button>
              )}
              {draftsProduct && (
                <Button asChild size="lg" className="justify-start">
                  <Link to="/w/$workspaceId/products" params={{ workspaceId }}>
                    <Package aria-hidden />
                    {t("team.room.products")}
                  </Link>
                </Button>
              )}
              {studio ? (
                <Button asChild size="lg" className="justify-start">
                  <Link to={studio} params={{ workspaceId }}>
                    <Box aria-hidden />
                    {t(chosen.tasks.inReview > 0 ? "team.product.studio.review" : "team.product.studio.open")}
                  </Link>
                </Button>
              ) : null}
              {can(chosen, "talk") && (
                <Button size="lg" variant={studio || elsewhere ? "outline" : "default"} className="justify-start" onClick={() => setDoing({ roleId: chosen.id, what: "talk" })}>
                  <MessageCircle aria-hidden />
                  {t("team.room.talk", { role: t(`roles.${chosen.id}.name`) })}
                </Button>
              )}
              {!studio && hasWork && (
                <Button size="lg" variant="outline" className="justify-start" onClick={() => setDoing({ roleId: chosen.id, what: "work" })}>
                  <FolderOpen aria-hidden />
                  {t(chosen.tasks.inReview > 0 ? "team.room.review" : "team.room.work", { role: t(`roles.${chosen.id}.name`) })}
                </Button>
              )}
              <AutoApproveSwitch workspaceId={workspaceId} role={chosen} canChange={manages} />
              {hasWork && (
                <Button asChild size="lg" variant="outline" className="justify-start">
                  <Link to="/w/$workspaceId/team/$roleId/work" params={{ workspaceId, roleId: chosen.id }}>
                    <History aria-hidden />
                    {t("team.work.history")}
                  </Link>
                </Button>
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>

      {doing?.what === "talk" && <RoleTalkDialog key={doing.roleId} workspaceId={workspaceId} roleId={doing.roleId} onClose={() => setDoing(null)} />}
      {doing?.what === "work" && <RoleWorkDialog key={doing.roleId} workspaceId={workspaceId} roleId={doing.roleId} onClose={() => setDoing(null)} />}
    </section>
  );
}
