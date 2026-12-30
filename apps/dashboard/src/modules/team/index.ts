/** Public surface of the team module. Other code imports only from here. */
export { teamRoutes } from "./routes";
/** Its parts on a workspace's home. */
export { NeedsYou, type WaitingRow } from "./features/home/needs-you";
/** How many tasks wait for the person: beside Tasks in the side menu. */
export { TasksBadge } from "./shared/tasks-badge";
/** The team's work as cards of the chat, reviewed there: one piece of it, and a campaign's plan and drafts as one. */
export { TaskReviewCard } from "./features/review/task-review-card";
export { CampaignReviewCard } from "./features/review/campaign-review-card";
/** The workspace's tasks as the shell already reads them again: what follows the team's work reads this, never on a pace of its own. */
export { taskListQuery } from "./shared/task-queries";
export { TeamNow } from "./features/home/team-now";
/** On a campaign's page: where its work stands, and the tasks that wait for the person or are being made. */
export { CampaignWork } from "./features/campaign-work/campaign-work";
/** Told on every page of a workspace: the team's work as it moves. */
export { TaskToasts } from "./features/notices/task-toasts";
/** Asking the Videographer from the place a video is for (a store's editors): the window, and the place's memory of its ask. */
export { AskVideoDialog } from "./features/video/ask-video.dialog";
export { useVideoPlace, type VideoPlace } from "./features/video/use-video-place";
export type { VideoPending } from "./features/video/video-place-rules";
/** What was decided for a piece of work (its brief: pictures, a storyboard, a page's sections), drawn and edited the same on a plan's line and on a chat's card. */
export { BriefView, StoryboardView } from "./shared/brief-view";
export { BriefEditor } from "./shared/brief-editor";
/** A campaign's look, picked the same on its plan and on a chat's card. */
export { PageKindSelect } from "./shared/page-kind-select";
export { type PageKind, pageKindOf } from "./shared/page-kinds";
export { StyleSelect } from "./shared/style-select";
export { campaignStyleOf } from "./shared/campaign-styles";
export { StoryboardEditor } from "./shared/storyboard-editor";
export { useVideoOptions } from "./shared/use-video-options";
export { briefOf, briefOrNone, briefPartOf, DIRECTION_MAX, storyboardOf, storyboardProblem, type Storyboard, type TaskBrief } from "./shared/brief";
