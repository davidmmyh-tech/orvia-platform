/** The dashboard's catalog pages, under `/w/$workspaceId/products` (commerce/catalog.md, Routes), the store's orders, shoppers and sales (commerce/orders.md, sales.md), and its discounts (commerce/discounts.md). */
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { createRoute, Link, Navigate, redirect, useNavigate } from "@tanstack/react-router";
import { Upload } from "lucide-react";
import { FlagClosed } from "@/lib/flag-gate";
import { flagsQuery } from "@/lib/flags";
import { workspaceLeftBytes } from "@/lib/limits";
import { signedInRoute, useMe } from "@/root-route";
import { DraftsCard } from "./features/drafts/drafts.card";
import { OnlinePaymentPage } from "./features/online-payment/online-payment.page";
import { OrderPage } from "./features/order/order.page";
import { OrdersPage } from "./features/orders/orders.page";
import { RevenuePage } from "./features/revenue/revenue.page";
import { SalesPage } from "./features/sales/sales.page";
import { CouriersPage } from "./features/couriers/couriers.page";
import { DiscountsPage } from "./features/discounts/discounts.page";
import { ImportPage } from "./features/import/import.page";
import { MarketplacesPage } from "./features/marketplaces/marketplaces.page";
import { ShoppersPage } from "./features/shoppers/shoppers.page";
import { ProductPage } from "./features/product/product.page";
import { ProductsPage } from "./features/products/products.page";
import { CatalogSettingsPage } from "./features/settings/settings.page";
import { PaymentsPage } from "./features/payments/payments.page";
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
const importLink = (workspaceId: string) => (label: string) => (
  <Button asChild variant="outline" size="sm">
    <Link to="/w/$workspaceId/products/import" params={{ workspaceId }}>
      <Upload aria-hidden />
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
const paymentsLink = (workspaceId: string) => (label: string) => (
  <Button asChild variant="outline" size="sm">
    <Link to="/w/$workspaceId/products/payments" params={{ workspaceId }}>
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
          importLink={importLink(workspaceId)}
          shippingLink={shippingLink(workspaceId)}
          paymentsLink={paymentsLink(workspaceId)}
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
        <ShippingPage key={workspaceId} workspaceId={workspaceId} back={backToProducts(workspaceId)} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** Products from the merchant's own file. */
const importRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/products/import",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function ImportRoute() {
    const { workspaceId } = importRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <ImportPage key={workspaceId} workspaceId={workspaceId} back={backToProducts(workspaceId)} websiteLink={websiteLink(workspaceId)} />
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

const backToOrders = (workspaceId: string) => (label: string) => (
  <Button asChild variant="ghost" size="sm">
    <Link to="/w/$workspaceId/orders" params={{ workspaceId }}>
      {label}
    </Link>
  </Button>
);

/** The store's orders (commerce/orders.md). */
const ordersRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/orders",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function OrdersRoute() {
    const { workspaceId } = ordersRoute.useParams();
    const navigate = useNavigate();
    return (
      <FlagClosed flag="sites">
        <OrdersPage
          key={workspaceId}
          workspaceId={workspaceId}
          orderLink={(orderId, label) => (
            <Link to="/w/$workspaceId/orders/$orderId" params={{ workspaceId, orderId }} className="underline-offset-4 hover:underline">
              {label}
            </Link>
          )}
          websiteLink={websiteLink(workspaceId)}
          onTyped={(orderId) => void navigate({ to: "/w/$workspaceId/orders/$orderId", params: { workspaceId, orderId } })}
        />
      </FlagClosed>
    );
  },
});

/** One order. */
const orderRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/orders/$orderId",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function OrderRoute() {
    const { workspaceId, orderId } = orderRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <OrderPage key={orderId} workspaceId={workspaceId} orderId={orderId} back={backToOrders(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** The store's shoppers, for the owner and admins. */
const shoppersRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/shoppers",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function ShoppersRoute() {
    const { workspaceId } = shoppersRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <ShoppersPage key={workspaceId} workspaceId={workspaceId} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** The store's sales (commerce/sales.md). */
const salesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/sales",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function SalesRoute() {
    const { workspaceId } = salesRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <SalesPage key={workspaceId} workspaceId={workspaceId} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** What each campaign and channel sold (commerce/revenue.md): the owner and admins. */
const revenueRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/revenue",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function RevenueRoute() {
    const { workspaceId } = revenueRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <RevenuePage key={workspaceId} workspaceId={workspaceId} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** The store's discounts (commerce/discounts.md). */
const discountsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/discounts",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function DiscountsRoute() {
    const { workspaceId } = discountsRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <DiscountsPage key={workspaceId} workspaceId={workspaceId} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** Handing orders to a courier: coming, so the page only says so. */
const couriersRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/couriers",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function CouriersRoute() {
    const { workspaceId } = couriersRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <CouriersPage shippingLink={shippingLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

/** Paying online, while staff have not opened it: coming, so the page only says so. Open, its settings page is the one to see. */
const onlinePaymentRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/online-payment",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function OnlinePaymentRoute() {
    const { workspaceId } = onlinePaymentRoute.useParams();
    // Read as answered, not through useFlag: that says "on" while loading, which would lead away too early.
    const open = useQuery(flagsQuery).data?.store_payments === true;
    if (open) return <Navigate to="/w/$workspaceId/products/payments" params={{ workspaceId }} replace />;
    return (
      <FlagClosed flag="sites">
        <OnlinePaymentPage
          ordersLink={(label) => (
            <Button asChild variant="outline">
              <Link to="/w/$workspaceId/orders" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
        />
      </FlagClosed>
    );
  },
});

/** The store's products on marketplaces too (plans/16-marketplaces.md): coming, so the page only says so. */
const marketplacesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/marketplaces",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function MarketplacesRoute() {
    const { workspaceId } = marketplacesRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <MarketplacesPage
          productsLink={(label) => (
            <Button asChild variant="outline">
              <Link to="/w/$workspaceId/products" params={{ workspaceId }}>
                {label}
              </Link>
            </Button>
          )}
        />
      </FlagClosed>
    );
  },
});

/** The store's own payment account, for paying online (commerce/online-payment.md): the owner and admins. */
const paymentsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/w/$workspaceId/products/payments",
  beforeLoad: ({ context, params }) => opens(context.me.workspaces, params.workspaceId),
  component: function PaymentsRoute() {
    const { workspaceId } = paymentsRoute.useParams();
    return (
      <FlagClosed flag="sites">
        <PaymentsPage key={workspaceId} workspaceId={workspaceId} back={backToProducts(workspaceId)} websiteLink={websiteLink(workspaceId)} />
      </FlagClosed>
    );
  },
});

export const catalogRoutes = [productsRoute, settingsRoute, shippingRoute, paymentsRoute, importRoute, productRoute, ordersRoute, orderRoute, shoppersRoute, salesRoute, revenueRoute, discountsRoute, marketplacesRoute, couriersRoute, onlinePaymentRoute] as const;
