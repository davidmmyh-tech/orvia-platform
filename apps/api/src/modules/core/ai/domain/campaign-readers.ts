import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { campaignStateOf } from "./campaign-rules";
import { WorkspaceReaders } from "./workspace-readers";

const CAMPAIGNS_READ = 20;

/** What the Team lead can read of the campaigns (docs/features/ai-and-chat.md, Reading): their goals, where each is, and what they used. */
@Injectable()
export class CampaignReaders implements OnModuleInit {
  constructor(
    private readonly readers: WorkspaceReaders,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.readers.register({
      name: "campaigns",
      about: "the workspace's campaigns, newest first: title, goal, state (draft, preparing, created), its tasks by status, and the credits it used. The question searches by title or goal.",
      read: async ({ workspaceId }, query) => {
        const rows = await this.prisma.campaign.findMany({
          where: { workspaceId, ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" } }, { goal: { contains: query, mode: "insensitive" } }] } : {}) },
          orderBy: { updatedAt: "desc" },
          take: CAMPAIGNS_READ,
          select: { title: true, goal: true, creditsUsed: true, updatedAt: true, plan: { select: { status: true } }, tasks: { select: { status: true } } },
        });
        return rows.map(({ plan, tasks, ...row }) => {
          const statuses = tasks.map((task) => task.status);
          return { ...row, state: campaignStateOf(plan?.status === "approved", statuses), tasks: Object.fromEntries([...new Set(statuses)].map((status) => [status, statuses.filter((one) => one === status).length])) };
        });
      },
    });
  }
}
