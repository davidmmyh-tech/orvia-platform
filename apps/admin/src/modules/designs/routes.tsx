/** The admin's custom design pages (sites/custom-designs.md): the requests and one request. Staff admins only. */
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { signedInRoute } from "@/root-route";
import { DesignRequestPage } from "./features/request/design-request.page";
import { DesignRequestsPage } from "./features/requests/design-requests.page";
import { STATUS_ORDER } from "./shared/design-labels";
import type { DesignStatus } from "./shared/designs.service";

const adminOnly = ({ context }: { context: { staff: { role: string } } }) => {
  if (context.staff.role !== "admin") throw redirect({ to: "/" });
};
const linkClassName = "underline-offset-4 hover:underline";

function RequestsRoute() {
  const { status } = requestsRoute.useSearch();
  const navigate = useNavigate();
  return (
    <DesignRequestsPage
      status={status}
      onStatus={(next) => void navigate({ to: "/designs", search: { status: next } })}
      requestLink={(row, children) => (
        <Link to="/designs/$requestId" params={{ requestId: row.id }} className={linkClassName}>
          {children}
        </Link>
      )}
    />
  );
}

const requestsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/designs",
  validateSearch: (search: Record<string, unknown>): { status?: DesignStatus } => ({
    status: STATUS_ORDER.includes(search.status as DesignStatus)
      ? (search.status as DesignStatus)
      : undefined,
  }),
  beforeLoad: adminOnly,
  component: RequestsRoute,
});

function RequestRoute() {
  const { requestId } = requestRoute.useParams();
  return (
    <DesignRequestPage
      key={requestId}
      requestId={requestId}
      back={
        <Link
          to="/designs"
          search={{ status: undefined }}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Design requests
        </Link>
      }
      accountLink={(accountId, children) => (
        <Link to="/accounts/$accountId" params={{ accountId }} className={linkClassName}>
          {children}
        </Link>
      )}
    />
  );
}

const requestRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/designs/$requestId",
  beforeLoad: adminOnly,
  component: RequestRoute,
});

export const designsRoutes = [requestsRoute, requestRoute] as const;
