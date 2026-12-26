import { toast } from "@orvistra/ui/ui/sonner";
import { createRoute, redirect, useNavigate } from "@tanstack/react-router";
import { type ChosenPlanSearch, chosenPlanSearch, readChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { signedInRoute, useMe } from "@/root-route";
import { CustomizePage } from "./features/customize/customize.page";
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
  return (
    <BillingPage
      accountId={accountId}
      isOwner={isOwner}
      planEnded={account?.planEnded ?? false}
      buy={buy ?? null}
      onBuyClosed={() => void navigate({ search: {}, replace: true })}
    />
  );
}

/** What "Buy more" opens: an add-on, bought once. An extra workspace is added on "Customize your plan". */
const BUYABLE = ["users", "aiCredits"] as const;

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
  return <PlansPage accountId={accountId} chosen={readChosenPlan(plansRoute.useSearch())} />;
}

const plansRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing/plans",
  // ?plan=&period=: what was being customised, to choose another package and keep the rest.
  validateSearch: (search: Record<string, unknown>) => chosenPlanSearch(readChosenPlan(search)),
  beforeLoad: ownerOnly,
  component: PlansRoute,
});

function CustomizeRoute() {
  const { accountId } = customizeRoute.useParams();
  const { pay, ...search } = customizeRoute.useSearch();
  const navigate = useNavigate({ from: customizeRoute.fullPath });
  const { t } = useT();
  const isOwner = useMe().accounts.some((a) => a.id === accountId && a.role === "owner");
  return (
    <CustomizePage
      accountId={accountId}
      isOwner={isOwner}
      chosen={readChosenPlan(search)}
      review={pay === true}
      // The address holds the choice, so it can be reloaded, shared or finished on another device.
      onChange={(chosen) => void navigate({ search: { ...chosenPlanSearch(chosen), ...(pay ? { pay } : {}) }, replace: true })}
      onEdit={() => void navigate({ search })}
      onDone={(done) => {
        const said = done ? [done.bought && t("billing.customize.bought"), done.saved && t("billing.customize.saved")].filter(Boolean) : [];
        if (said.length > 0) toast.success(said.join(" "));
        void navigate({ to: "/accounts/$accountId/billing", params: { accountId }, search: {} });
      }}
    />
  );
}

const customizeRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts/$accountId/billing/customize",
  // ?plan=&period=&workspaces=&websites=&blocks=: the choice. &pay: the last step after the landing.
  validateSearch: (search: Record<string, unknown>): ChosenPlanSearch & { pay?: true } => ({
    ...chosenPlanSearch(readChosenPlan(search)),
    ...(search.pay ? { pay: true as const } : {}),
  }),
  // A member lands here with a plan chosen on the landing too: the page says the owner pays.
  beforeLoad: membersOnly,
  component: CustomizeRoute,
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

export const billingRoutes = [billingRoute, plansRoute, customizeRoute, paymentsRoute, receiptRoute] as const;
