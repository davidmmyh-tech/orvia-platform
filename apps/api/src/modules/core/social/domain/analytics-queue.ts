import type { JobData } from "@/infra/queue/queue.module";

/** One job, every minute: the analytics sweep (SocialAnalytics.sweep). */
export const SOCIAL_ANALYTICS_QUEUE = "social.analytics";
export type SocialAnalyticsJob = JobData<Record<string, never>>;
