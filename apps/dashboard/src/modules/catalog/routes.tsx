/** The dashboard's catalog pages, under `/w/$workspaceId/products` (commerce/catalog.md, Routes). */
import { Button } from "@orvistra/ui/ui/button";
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { FlagClosed } from "@/lib/flag-gate";
import { workspaceLeftBytes } from "@/lib/limits";
import { signedInRoute, useMe } from "@/root-route";
import { DraftsCard } from "./features/drafts/drafts.card";
import { ProductPage } from "./features/product/product.page";
import { ProductsPage } from "./features/products/products.page";
import { CatalogSettingsPage } from "./features/settings/settings.page";
import { ShippingPage } from "./features/shipping/shipping.page";

/** A workspace the user cannot open sends them home. */
const opens = (workspaces: ReadonlyArray<{ id: string }>, workspaceId: string) => {
  if (!workspaces.some((w) => w.id === workspaceId)) throw redirect({ to: "/" });
};

const websiteLink = (workspaceId: string) => (label: string) => (
  <Button asChild variant="outline" size="sm">
    <Link to="/w/$workspaceId/website" params={{ workspaceId }}>
      {label}
    </Link>
  </Button>
);
const settingsLink = (workspaceId: string) => (label: string) => (
  <Button asChild variant="outline" size="sm">
    <Link to="/w/$workspaceId/products/settings" params={{ workspaceId }}>
      {label}
    </Link>
  </Button>
);
const shippingLink = (workspaceId: string) => (label: string) => (
  <Button asChild variant="outline" size="sm">
    <Link to="/w/$workspaceId/products/shipping" params={{ workspaceId }}>
      {label}
    </Link>
  </Button>
);
const backToProducts = (workspaceId: string) => (label: string) => (
  <Button asChild variant="ghost" size="sm">
    <Link to="/w/$workspaceId/products" params={{ workspaceId }}>
      {label}
    </Link>
  </Button>
);

/** The store's products. The catalog is part of the website: with `sites` off, the page says so in its place. */
const productsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/products",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function ProductsRoute() {
    const { workspaceId } = productsRoute.useParams();
    const me = useMe();
    const navigate = useNavigate();
    const open = (productId: string) => void navigate({ to: "/w/$workspaceId/products/$productId", params: { workspaceId, productId } });
    return (
      <FlagClosed flag="sites">
        {/* A new page for another workspace: no filter carries over. */}
        <ProductsPage
          key={workspaceId}
          workspaceId={workspaceId}
          productLink={(productId, label) => (
            <Link to="/w/$workspaceId/products/$productId" params={{ workspaceId, productId }} className="underline-offset-4 hover:underline">
              {label}
            </Link>
          )}
          settingsLink={settingsLink(workspaceId)}
          shippingLink={shippingLink(workspaceId)}
          websiteLink={websiteLink(workspaceId)}
          team={<DraftsCard workspaceId={workspaceId} leftBytes={workspaceLeftBytes(me, workspaceId)} onApproved={open} />}
          onCreated={open}
        />
      </FlagClosed>
    );
  },
});

/** The store's currency and stock rule, its categories and its specs. */
const settingsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/products/settings",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function CatalogSettingsRoute() {
    const { workspaceId } = settingsRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <CatalogSettingsPage key={workspaceId} workspaceId={workspaceId} back={backToProducts(workspaceId)} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** How orders reach shoppers, and the store's number for orders through chat. */
const shippingRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/products/shipping",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function ShippingRoute() {
    const { workspaceId } = shippingRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <ShippingPage key={workspaceId} workspaceId={workspaceId} back={backToProducts(workspaceId)} settingsLink={settingsLink(workspaceId)} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** One product. */
const productRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/products/$productId",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function ProductRoute() {
    const { workspaceId, productId } = productRoute.useParams();
    const me = useMe();
    const navigate = useNavigate();
    return (
      <FlagClosed flag="sites">
        {/* Another product is another page: nothing open carries over. */}
        <ProductPage
          key={productId}
          workspaceId={workspaceId}
          productId={productId}
          leftBytes={workspaceLeftBytes(me, workspaceId)}
          back={backToProducts(workspaceId)}
          settingsLink={settingsLink(workspaceId)}
          websiteLink={websiteLink(workspaceId)}
          team={<DraftsCard workspaceId={workspaceId} productId={productId} leftBytes={workspaceLeftBytes(me, workspaceId)} onApproved={() => undefined} />}
          onCopied={(copyId) => void navigate({ to: "/w/$workspaceId/products/$productId", params: { workspaceId, productId: copyId } })}
          onDeleted={() => void navigate({ to: "/w/$workspaceId/products", params: { workspaceId } })}
        />
      </FlagClosed>
    );
  },
});

export const catalogRoutes = [productsRoute, settingsRoute, shippingRoute, productRoute] as const;
