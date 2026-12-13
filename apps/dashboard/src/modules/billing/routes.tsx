import { createRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { signedInRoute, useMe } from "@/root-route";
import { BillingPage } from "./features/overview/billing.page";
import { PaymentsPage } from "./features/payments/payments.page";
import { PlansPage } from "./features/plans/plans.page";
import { ReceiptPage } from "./features/receipt/receipt.page";
import { RefundDialog } from "./features/refund/refund.dialog";

type AccountContext = {
  context: { me: { accounts: { id: string; role: string }[] } };
  params: { accountId: string };
};

/** Billing: anyone in the account reads the plan; anyone else goes home (subscriptions-and-payments.md, Routes). */
const membersOnly = ({ context, params }: AccountContext) => {
  if (!context.me.accounts.some((a) => a.id === params.accountId)) throw redirect({ to: "/" });
};

/** Plans, payments and receipts: the owner; others see the plan instead. */
const ownerOnly = (args: AccountContext) => {
  membersOnly(args);
  if (!args.context.me.accounts.some((a) => a.id === args.params.accountId && a.role === "owner")) {
    throw redirect({
      to: "/accounts/$accountId/billing",
      params: { accountId: args.params.accountId },
    });
  }
};

function BillingRoute() {
  const { accountId } = billingRoute.useParams();
  const { buy } = billingRoute.useSearch();
  const navigate = useNavigate({ from: billingRoute.fullPath });
  const me = useMe();
  return (
    <BillingPage
      accountId={accountId}
      isOwner={me.accounts.some((a) => a.id === accountId && a.role === "owner")}
      buy={buy ?? null}
      onBuyClosed={() => void navigate({ search: {}, replace: true })}
    />
  );
}

const BUYABLE = ["users", "workspaces", "aiCredits"] as const;

const billingRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing",
  // ?buy opens that add-on's dialog: "Buy more" at a limit links here.
  validateSearch: (search: Record<string, unknown>): { buy?: (typeof BUYABLE)[number] } =>
    BUYABLE.includes(search.buy as never) ? { buy: search.buy as (typeof BUYABLE)[number] } : {},
  beforeLoad: membersOnly,
  component: BillingRoute,
});

function PlansRoute() {
  const { accountId } = plansRoute.useParams();
  const router = useRouter();
  return (
    <PlansPage
      accountId={accountId}
      onDone={() =>
        void router.navigate({ to: "/accounts/$accountId/billing", params: { accountId } })
      }
    />
  );
}

const plansRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing/plans",
  beforeLoad: ownerOnly,
  component: PlansRoute,
});

function PaymentsRoute() {
  const { accountId } = paymentsRoute.useParams();
  return <PaymentsPage accountId={accountId} />;
}

const paymentsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing/payments",
  beforeLoad: ownerOnly,
  component: PaymentsRoute,
});

function ReceiptRoute() {
  const { accountId, paymentId } = receiptRoute.useParams();
  return (
    <ReceiptPage
      accountId={accountId}
      paymentId={paymentId}
      refund={<RefundDialog accountId={accountId} paymentId={paymentId} />}
    />
  );
}

const receiptRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing/payments/$paymentId",
  // Wrapped: passing ownerOnly itself would make the router infer the params from its type, dropping paymentId.
  beforeLoad: (args) => ownerOnly(args),
  component: ReceiptRoute,
});

export const billingRoutes = [billingRoute, plansRoute, paymentsRoute, receiptRoute] as const;
