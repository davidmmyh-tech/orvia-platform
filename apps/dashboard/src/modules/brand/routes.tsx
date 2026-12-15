/**
 * The dashboard's brand pages: the brand kit at `/w/$workspaceId/brand` and the files at
 * `/w/$workspaceId/files` (brand-assets.md, Routes).
 */
import { createRoute, redirect } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { storageUse } from "@/lib/limits";
import type { Me } from "@/lib/session";
import { signedInRoute, useMe } from "@/root-route";
import { BrandPage } from "./features/brand-kit/brand.page";
import { FilesPage } from "./features/files/files.page";

const opens = (me: Me, workspaceId: string) => me.workspaces.some((w) => w.id === workspaceId);

/** The storage the workspace's account has left; null when it has no limit. */
function leftBytesOf(me: Me, workspaceId: string): number | null {
  const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
  const account = me.accounts.find((a) => a.id === accountId);
  return account ? storageUse(account).leftBytes : null;
}

/**
 * Your brand and the workspace's files (brand-assets.md, Routes). A workspace the user cannot
 * open sends them home. With `brand_assets` off, each page says so in its place.
 */
const brandRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/brand",
  beforeLoad: ({ context, params }) => {
    if (!opens(context.me, params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function BrandRoute() {
    const { workspaceId } = brandRoute.useParams();
    const me = useMe();
    return (
      <FlagClosed flag="brand_assets">
        {/* A new page for another workspace: nothing open carries over. */}
        <BrandPage key={workspaceId} workspaceId={workspaceId} leftBytes={leftBytesOf(me, workspaceId)} />
      </FlagClosed>
    );
  },
});

const filesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/files",
  beforeLoad: ({ context, params }) => {
    if (!opens(context.me, params.workspaceId)) throw redirect({ to: "/" });
  },
  component: function FilesRoute() {
    const { workspaceId } = filesRoute.useParams();
    return (
      <FlagClosed flag="brand_assets">
        <FilesPage key={workspaceId} workspaceId={workspaceId} />
      </FlagClosed>
    );
  },
});

export const brandRoutes = [brandRoute, filesRoute] as const;
