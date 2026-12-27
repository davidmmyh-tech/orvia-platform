/** The dashboard's website page, at `/w/$workspaceId/website` (sites/store.md, Routes). */
import { Button } from "@orvistra/ui/ui/button";

import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";

import { FlagClosed } from "@/lib/flag-gate";
import { useFlag } from "@/lib/flags";
import { signedInRoute, useMe } from "@/root-route";
import { workspaceLeftBytes } from "@/lib/limits";
import { DesignPage } from "./features/design/design.page";
import { EditorPage } from "./features/editor/editor.page";
import { PageEditorPage } from "./features/page-editor/page-editor.page";
import { PagesPage } from "./features/pages/pages.page";
import { OwnDomainCard } from "./features/own-domain/own-domain.card";
import { PreviewCard } from "./features/preview/preview.card";
import { PublishCard } from "./features/publish/publish.card";
import { StorePage } from "./features/store/store.page";
import { TemplatesPage } from "./features/templates/templates.page";
import { EditorBack } from "./shared/editor-bar";

/**
 * A workspace's website. A workspace the user cannot open sends them home. With `sites` off, the
 * page says so in its place. The way to billing is offered to the account's owner, who alone opens it.
 */
const websiteRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId))
      throw redirect({ to: "/" });
  },
  component: function WebsiteRoute() {
    const { workspaceId } = websiteRoute.useParams();
    const me = useMe();
    const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
    const owns = me.accounts.some((a) => a.id === accountId && a.role === "owner");
    const pagesOpen = useFlag("site_pages");
    const manages = me.accounts.some(
      (a) => a.id === accountId && (a.role === "owner" || a.role === "admin"),
    );
    return (
      <FlagClosed flag="sites">
        {/* A new page for another workspace: nothing open carries over. */}
        <StorePage
          key={workspaceId}
          workspaceId={workspaceId}
          preview={(canReset) => <PreviewCard workspaceId={workspaceId} canReset={canReset} />}
          domain={(canEdit) => (
            <OwnDomainCard
              workspaceId={workspaceId}
              canEdit={canEdit}
              plansLink={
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
          )}
          publishing={(store) => <PublishCard workspaceId={workspaceId} store={store} />}
          editorLink={(label) => (
            <Button asChild size="sm">
              <Link to="/w/$workspaceId/website/editor" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
          templatesLink={(label) => (
            <Button asChild variant="outline" size="sm">
              <Link to="/w/$workspaceId/website/templates" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
          designLink={
            manages
              ? (label) => (
                  <Button asChild variant="outline" size="sm">
                    <Link to="/w/$workspaceId/website/design" params={{ workspaceId }}>
                      {label}
                    </Link>
                  </Button>
                )
              : undefined
          }
          pagesLink={
            pagesOpen
              ? (label) => (
                  <Button asChild variant="outline" size="sm">
                    <Link to="/w/$workspaceId/website/pages" params={{ workspaceId }}>
                      {label}
                    </Link>
                  </Button>
                )
              : undefined
          }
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
 * The site's editor (sites/editor.md), alone on the screen (the shell shows no menu here): the settings beside the store's
 * own page. Anyone who can open the workspace sees it; the account's owner and admins edit.
 */
const editorRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website/editor",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId))
      throw redirect({ to: "/" });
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
          back={(label, compact = false) => (
            <EditorBack
              label={label}
              compact={compact}
              link={(content, name) => (
                <Link to="/w/$workspaceId/website" params={{ workspaceId }} aria-label={name}>
                  {content}
                </Link>
              )}
            />
          )}
        />
      </FlagClosed>
    );
  },
});

/** Choosing the store's template (sites/templates.md): anyone who can open the workspace looks; the account's owner and admins choose. */
const templatesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website/templates",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId))
      throw redirect({ to: "/" });
  },
  component: function TemplatesRoute() {
    const { workspaceId } = templatesRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <TemplatesPage
          key={workspaceId}
          workspaceId={workspaceId}
          back={(label) => (
            <Button asChild variant="ghost" size="sm">
              <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
          editor={(label) => (
            <Button asChild variant="outline">
              <Link to="/w/$workspaceId/website/editor" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
        />
      </FlagClosed>
    );
  },
});

/** The store's custom pages (sites/custom-pages.md). */
const pagesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website/pages",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId))
      throw redirect({ to: "/" });
  },
  component: function PagesRoute() {
    const { workspaceId } = pagesRoute.useParams();
    const navigate = useNavigate();
    return (
      <FlagClosed flag="sites">
        <FlagClosed flag="site_pages">
          <PagesPage
            key={workspaceId}
            workspaceId={workspaceId}
            back={(label) => (
              <Button asChild variant="ghost" size="sm">
                <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
                  {label}
                </Link>
              </Button>
            )}
            pageLink={(pageId, label) => (
              <Button asChild variant="outline" size="sm">
                <Link to="/w/$workspaceId/website/pages/$pageId" params={{ workspaceId, pageId }}>
                  {label}
                </Link>
              </Button>
            )}
            onCreated={(page) =>
              void navigate({
                to: "/w/$workspaceId/website/pages/$pageId",
                params: { workspaceId, pageId: page.id },
              })
            }
          />
        </FlagClosed>
      </FlagClosed>
    );
  },
});

/** A custom page's editor, alone on the screen like the site's. */
const pageRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website/pages/$pageId",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId))
      throw redirect({ to: "/" });
  },
  component: function PageRoute() {
    const { workspaceId, pageId } = pageRoute.useParams();
    const me = useMe();
    return (
      <FlagClosed flag="sites">
        <FlagClosed flag="site_pages">
          <PageEditorPage
            key={pageId}
            workspaceId={workspaceId}
            pageId={pageId}
            leftBytes={workspaceLeftBytes(me, workspaceId)}
            back={(label, compact = false) => (
              <EditorBack
                label={label}
                compact={compact}
                link={(content, name) => (
                  <Link
                    to="/w/$workspaceId/website/pages"
                    params={{ workspaceId }}
                    aria-label={name}
                  >
                    {content}
                  </Link>
                )}
              />
            )}
          />
        </FlagClosed>
      </FlagClosed>
    );
  },
});

/**
 * A custom design of the store's own (sites/custom-designs.md): asked, paid and followed by the
 * account's owner and admins; the page says so to anyone else. Requests already sent stay here with
 * the `custom_designs` flag off, so it is not behind it.
 */
const designRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/website/design",
  beforeLoad: ({ context, params }) => {
    if (!context.me.workspaces.some((w) => w.id === params.workspaceId))
      throw redirect({ to: "/" });
  },
  component: function DesignRoute() {
    const { workspaceId } = designRoute.useParams();
    const me = useMe();
    const accountId = me.workspaces.find((w) => w.id === workspaceId)?.accountId;
    const owns = me.accounts.some((a) => a.id === accountId && a.role === "owner");
    return (
      <FlagClosed flag="sites">
        <DesignPage
          key={workspaceId}
          workspaceId={workspaceId}
          back={(label) => (
            <Button asChild variant="ghost" size="sm">
              <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
          templatesLink={(label) => (
            <Button asChild>
              <Link to="/w/$workspaceId/website/templates" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
          receiptLink={
            accountId && owns
              ? (paymentId, label) => (
                  <Button asChild variant="outline">
                    <Link
                      to="/accounts/$accountId/billing/payments/$paymentId"
                      params={{ accountId, paymentId }}
                    >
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

export const siteRoutes = [
  websiteRoute,
  editorRoute,
  templatesRoute,
  pagesRoute,
  pageRoute,
  designRoute,
] as const;
