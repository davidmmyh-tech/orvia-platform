import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { Clock } from "@/infra/clock/clock";
import { WorkspaceReaders } from "@/modules/core/ai/ai.module";
import { Posts } from "./posts";
import { PutOn } from "./put-on";

/** How far ahead the calendar is read. */
const POSTS_DAYS = 14;
/** How many of the team's tasks are read. */
const TASKS_READ = 30;

/**
 * What the Team chat can read of the team's work (docs/features/ai-and-chat.md, Reading): the tasks
 * that have not ended, what can be put on a piece, and the posts on the calendar. Through the team's own data, changing nothing.
 */
@Injectable()
export class TeamReaders implements OnModuleInit {
  constructor(
    private readonly readers: WorkspaceReaders,
    private readonly prisma: PrismaService,
    private readonly posts: Posts,
    private readonly putOn: PutOn,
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
      name: "putOn",
      about: 'what can be put on a picture or a video after it is made (a brief\'s "on"): whether there is a logo, the store\'s address and order number, the business\'s phone and where it is (only if it shows its address) as they would be written, and the products and discounts a name, a price or an offer can be read from, each with the id to name it by: "storeLink" is what "storeAddress" puts on, "orderNumber" what "whatsapp" does, "callNumber" what "phone" does and "place" what "address" does. Read it before deciding an "on"; what is not here is left off.',
      read: async ({ workspaceId }) => {
        const { logo, storeAddress, whatsapp, phone, address, products, discounts, languageDefault } = await this.putOn.options(workspaceId);
        // Under names of their own: these are the business's public details, and a reader's "phone" or "address" is taken out as a shopper's (workspace-readers.ts).
        return { logo, storeLink: storeAddress, orderNumber: whatsapp, callNumber: phone, place: address, products, discounts, languageDefault };
      },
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
