/** The admin's support pages (support-chat.md): the inbox, one conversation, and the hours. Support staff and admins; editors go to the CMS. */
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { signedInRoute } from "@/root-route";
import { ConversationPage } from "./features/conversation/conversation.page";
import { SupportHoursPage } from "./features/hours/support-hours.page";
import { SupportInboxPage } from "./features/inbox/support-inbox.page";
import type { SupportFilter } from "./shared/support.service";

const FILTERS: readonly SupportFilter[] = ["unassigned", "mine", "waiting_on_merchant", "closed"];
const linkClassName = "underline-offset-4 hover:underline";
/** Support staff and admins. The API checks again. */
const answersSupport = ({ context }: { context: { staff: { role: string } } }) => {
  if (context.staff.role === "editor") throw redirect({ to: "/cms" });
};

const backToInbox = (
  <Link to="/support" search={{ filter: undefined }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
    <ArrowLeft aria-hidden className="size-4" />
    Support
  </Link>
);

function InboxRoute() {
  const { filter } = inboxRoute.useSearch();
  const navigate = useNavigate();
  return (
    <SupportInboxPage
      filter={filter ?? "unassigned"}
      onFilter={(next) => void navigate({ to: "/support", search: { filter: next === "unassigned" ? undefined : next } })}
      conversationLink={(c, children) => (
        <Link to="/support/$conversationId" params={{ conversationId: c.id }} className={linkClassName}>
          {children}
        </Link>
      )}
      hoursLink={
        <Link to="/support/hours" className={linkClassName}>
          Support hours
        </Link>
      }
    />
  );
}

const inboxRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/support",
  validateSearch: (search: Record<string, unknown>): { filter?: SupportFilter } => ({
    filter: FILTERS.includes(search.filter as SupportFilter) && search.filter !== "unassigned" ? (search.filter as SupportFilter) : undefined,
  }),
  beforeLoad: answersSupport,
  component: InboxRoute,
});

function ConversationRoute() {
  const { conversationId } = conversationRoute.useParams();
  const { staff } = conversationRoute.useRouteContext();
  const isAdmin = staff.role === "admin";
  return (
    <ConversationPage
      // A new conversation starts its own composer and note switch.
      key={conversationId}
      conversationId={conversationId}
      staffId={staff.id}
      canAssign={isAdmin}
      backLink={backToInbox}
      accountLink={
        isAdmin
          ? (accountId, children) => (
              <Link to="/accounts/$accountId" params={{ accountId }} className={linkClassName}>
                {children}
              </Link>
            )
          : null
      }
    />
  );
}

const conversationRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/support/$conversationId",
  beforeLoad: answersSupport,
  component: ConversationRoute,
});

function HoursRoute() {
  const { staff } = hoursRoute.useRouteContext();
  return <SupportHoursPage canEdit={staff.role === "admin"} backLink={backToInbox} />;
}

const hoursRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/support/hours",
  beforeLoad: answersSupport,
  component: HoursRoute,
});

export const supportRoutes = [inboxRoute, hoursRoute, conversationRoute] as const;
