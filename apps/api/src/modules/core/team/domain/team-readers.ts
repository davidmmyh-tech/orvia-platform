import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { Clock } from "@/infra/clock/clock";
import { WorkspaceReaders } from "@/modules/core/ai/ai.module";
import { Posts } from "./posts";

/** How far ahead the calendar is read. */
const POSTS_DAYS = 14;
/** How many of the team's tasks are read. */
const TASKS_READ = 30;

/**
 * What the Team lead can read of the team's work (docs/features/ai-and-chat.md, Reading): the tasks
 * that have not ended, and the posts on the calendar. Through the team's own data, changing nothing.
 */
@Injectable()
export class TeamReaders implements OnModuleInit {
  constructor(
    private readonly readers: WorkspaceReaders,
    private readonly prisma: PrismaService,
    private readonly posts: Posts,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.readers.register({
      name: "tasks",
      about: "the team's work that has not ended: which role, what it is making, its status (queued, working, in review, changes asked, failed) and its campaign.",
      read: ({ workspaceId }) =>
        this.prisma.campaignTask.findMany({
          where: { workspaceId, status: { notIn: ["approved", "cancelled"] } },
          orderBy: { updatedAt: "desc" },
          take: TASKS_READ,
          select: { role: true, what: true, status: true, error: true, updatedAt: true, campaign: { select: { title: true } } },
        }),
    });
    this.readers.register({
      name: "posts",
      about: `the posts on the calendar for the next ${POSTS_DAYS} days: channel, when, caption and status.`,
      read: async ({ workspaceId }) => {
        const now = this.clock.now();
        return (await this.posts.list(workspaceId, now, new Date(now.getTime() + POSTS_DAYS * 86_400_000))).posts;
      },
    });
  }
}
