/** The admin's AI pages: the settings, the team's numbers and social publishing (`/ai`, admins) and feedback on outputs (`/ai/feedback`, admins and editors). */
import { Button } from "@orvistra/ui/ui/button";
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, MessageSquareWarning } from "lucide-react";
import { signedInRoute } from "@/root-route";
import { AiFeedbackPage } from "./features/ai-feedback/ai-feedback.page";
import { parseFilter } from "./features/ai-feedback/ai-feedback.schema";
import { AiSettingsPage } from "./features/ai-settings/ai-settings.page";
import { BriefNumbers } from "./features/brief-numbers/brief-numbers";
import { FeedbackItemDialog } from "./features/feedback-item/feedback-item.dialog";
import { SocialAnalytics } from "./features/social-analytics/social-analytics";
import { SocialPublishing } from "./features/social-publishing/social-publishing";
import { TeamTasks } from "./features/team-tasks/team-tasks";
import type { FeedbackFilter } from "./shared/ai-feedback.service";

const accountLink = (accountId: string) => (
  <Link to="/accounts/$accountId" params={{ accountId }} className="text-[13px] font-semibold text-brand-text underline underline-offset-4">
    Open account
  </Link>
);

const aiRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/ai",
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: () => (
    <div className="space-y-6">
      <AiSettingsPage
        actions={
          <Button asChild variant="outline">
            <Link to="/ai/feedback" search={{}}>
              <MessageSquareWarning aria-hidden />
              Feedback on outputs
            </Link>
          </Button>
        }
      />
      <BriefNumbers />
      <TeamTasks accountLink={accountLink} />
      <SocialPublishing accountLink={accountLink} />
      <SocialAnalytics accountLink={accountLink} />
    </div>
  ),
});

type FeedbackSearch = FeedbackFilter & { item?: string };

function FeedbackRoute() {
  const { item, ...filter } = feedbackRoute.useSearch();
  const { staff } = feedbackRoute.useRouteContext();
  const navigate = useNavigate();
  const go = (search: FeedbackSearch) => void navigate({ to: "/ai/feedback", search });
  return (
    <>
      {staff.role === "admin" && (
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/ai">
            <ArrowLeft aria-hidden className="rtl:rotate-180" />
            AI
          </Link>
        </Button>
      )}
      <AiFeedbackPage filter={filter} onFilter={go} onOpen={(opened) => go({ ...filter, item: opened.id })} />
      {item && <FeedbackItemDialog key={item} feedbackId={item} canDelete={staff.role === "admin"} onClose={() => go(filter)} />}
    </>
  );
}

/** Feedback on outputs (output-feedback.md). Admins and editors; the open item is `?item=`. */
const feedbackRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/ai/feedback",
  validateSearch: (search: Record<string, unknown>): FeedbackSearch => ({
    ...parseFilter(search),
    item: typeof search.item === "string" && search.item ? search.item : undefined,
  }),
  component: FeedbackRoute,
});

export const aiRoutes = [aiRoute, feedbackRoute] as const;
