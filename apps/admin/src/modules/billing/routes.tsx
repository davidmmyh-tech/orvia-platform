/**
 * The admin's billing pages: payments at `/billing/payments`, refund requests at `/billing/refunds`
 * and one request (subscriptions-and-payments.md). Admins only.
 */
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { PaymentsPage } from "./features/payments/payments.page";
import { RefundDetailPage } from "./features/refund-detail/refund-detail.page";
import { RefundsPage } from "./features/refunds/refunds.page";
import type { PaymentsFilter } from "./shared/billing.service";

const linkClassName = "underline-offset-4 hover:underline";
/** Staff admins only: editors go to the CMS. The API checks again. */
const adminOnly = ({ context }: { context: { staff: { role: string } } }) => {
  if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
};

const accountLink = (accountId: string, children: React.ReactNode) => (
  <Link to="/accounts/$accountId" params={{ accountId }} className={linkClassName}>
    {children}
  </Link>
);

const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | undefined =>
  options.includes(value as T) ? (value as T) : undefined;

function PaymentsRoute() {
  const filter = paymentsRoute.useSearch();
  const navigate = useNavigate();
  return (
    <PaymentsPage
      filter={filter}
      onFilter={(next) => void navigate({ to: "/billing/payments", search: next })}
      accountLink={accountLink}
    />
  );
}

/** Every payment, and the billing numbers (billing/subscriptions-and-payments.md). */
const paymentsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/billing/payments",
  validateSearch: (search: Record<string, unknown>): PaymentsFilter => ({
    slot: oneOf(search.slot, ["egypt", "global"] as const),
    status: oneOf(search.status, ["pending", "succeeded", "failed"] as const),
    page: typeof search.page === "number" && search.page > 1 ? search.page : undefined,
  }),
  beforeLoad: adminOnly,
  component: PaymentsRoute,
});

function RefundsRoute() {
  return (
    <RefundsPage
      requestLink={(request, children) => (
        <Link
          to="/billing/refunds/$requestId"
          params={{ requestId: request.id }}
          className={linkClassName}
        >
          {children}
        </Link>
      )}
    />
  );
}

const refundsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/billing/refunds",
  beforeLoad: adminOnly,
  component: RefundsRoute,
});

function RefundRoute() {
  const { requestId } = refundRoute.useParams();
  return <RefundDetailPage requestId={requestId} accountLink={accountLink} />;
}

const refundRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/billing/refunds/$requestId",
  beforeLoad: adminOnly,
  component: RefundRoute,
});

export const billingRoutes = [paymentsRoute, refundsRoute, refundRoute] as const;
