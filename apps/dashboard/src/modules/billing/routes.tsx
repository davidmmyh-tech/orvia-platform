import { createRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { chosenPlanSearch, readChosenPlan } from "@/lib/chosen-plan";
import { signedInRoute, useMe } from "@/root-route";
import { LinesSection } from "./features/lines/lines.section";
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
  const account = me.accounts.find((a) => a.id === accountId);
  const isOwner = account?.role === "owner";
  const closed = () => void navigate({ search: {}, replace: true });
  return (
    <BillingPage
      accountId={accountId}
      isOwner={isOwner}
      planEnded={account?.planEnded ?? false}
      buy={buy && buy !== "workspaces" ? buy : null}
      onBuyClosed={closed}
      lines={
        <LinesSection
          accountId={accountId}
          isOwner={isOwner}
          buy={buy === "workspaces"}
          onBuyClosed={closed}
        />
      }
    />
  );
}

/** What "Buy more" opens: a one-time add-on, or a workspace slot, a renewing line (billing/renewing-lines.md). */
const BUYABLE = ["users", "aiCredits", "workspaces"] as const;

const billingRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing",
  // ?buy opens that dialog: "Buy more" at a limit links here.
  validateSearch: (search: Record<string, unknown>): { buy?: (typeof BUYABLE)[number] } =>
    BUYABLE.includes(search.buy as never) ? { buy: search.buy as (typeof BUYABLE)[number] } : {},
  beforeLoad: membersOnly,
  component: BillingRoute,
});

function PlansRoute() {
  const { accountId } = plansRoute.useParams();
  const chosen = readChosenPlan(plansRoute.useSearch());
  const router = useRouter();
  return (
    <PlansPage
      accountId={accountId}
      chosen={chosen}
      onDone={() =>
        void router.navigate({ to: "/accounts/$accountId/billing", params: { accountId } })
      }
    />
  );
}

const plansRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing/plans",
  // ?plan=&period=: a package chosen on the landing, its payment opened at once.
  validateSearch: (search: Record<string, unknown>) => chosenPlanSearch(readChosenPlan(search)),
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
