/** The dashboard's website page, at `/w/$workspaceId/website` (sites/store.md, Routes). */
import { Button } from "@orvistra/ui/ui/button";
import { createRoute, Link, redirect } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { signedInRoute, useMe } from "@/root-route";
import { workspaceLeftBytes } from "@/lib/limits";
import { EditorPage } from "./features/editor/editor.page";
import { PreviewCard } from "./features/preview/preview.card";
import { PublishCard } from "./features/publish/publish.card";
import { StorePage } from "./features/store/store.page";

/**
 * A workspace's website. A workspace the user cannot open sends them home. With `sites` off, the
 * page says so in its place. The way to billing is offered to the account's owner, who alone opens it.
 */
const websiteRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function WebsiteRoute() {
    const { workspaceId } = websiteRoute.useParams();
    const me = useMe();
    const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
    const owns = me.accounts.some((a) => a.id === accountId && a.role === "owner");
    return (
      <FlagClosed flag="sites">
        {/* A new page for another workspace: nothing open carries over. */}
        <StorePage
          key={workspaceId}
          workspaceId={workspaceId}
          preview={(canReset) => <PreviewCard workspaceId={workspaceId} canReset={canReset} />}
          publishing={(store) => <PublishCard workspaceId={workspaceId} store={store} />}
          editorLink={(label) => (
            <Button asChild size="sm">
              <Link to="/w/$workspaceId/website/editor" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
          billingLink={
            accountId && owns
              ? (label) => (
                  <Button asChild variant="outline" size="sm">
                    <Link to="/accounts/$accountId/billing" params={{ accountId }}>
                      {label}
                    </Link>
                  </Button>
                )
              : undefined
          }
        />
      </FlagClosed>
    );
  },
});

/**
 * The site's editor (sites/editor.md), edge to edge in the shell: the settings beside the store's
 * own page. Anyone who can open the workspace sees it; the account's owner and admins edit.
 */
const editorRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website/editor",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function EditorRoute() {
    const { workspaceId } = editorRoute.useParams();
    const me = useMe();
    return (
      <FlagClosed flag="sites">
        <EditorPage
          key={workspaceId}
          workspaceId={workspaceId}
          leftBytes={workspaceLeftBytes(me, workspaceId)}
          back={(label) => (
            <Button asChild variant="ghost" size="sm">
              <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
        />
      </FlagClosed>
    );
  },
});

export const siteRoutes = [websiteRoute, editorRoute] as const;
