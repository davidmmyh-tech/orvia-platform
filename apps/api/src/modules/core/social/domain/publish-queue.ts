import type { JobData } from "@/infra/queue/queue.module";

/** One job, every minute: the publishing sweep (PostPublisher.sweep). */
export const PUBLISH_POSTS_QUEUE = "social.publish-posts";
export type PublishPostsJob = JobData<Record<string, never>>;
