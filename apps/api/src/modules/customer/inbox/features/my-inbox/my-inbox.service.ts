import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { openWorkspaces } from "@/modules/core/auth/auth.module";
import { type MyInboxDto, StoreMessages } from "@/modules/core/inbox/inbox.module";

/** What waits for a person across every workspace they can open (sites/messages.md, the top bar). */
@Injectable()
export class MyInboxService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messages: StoreMessages,
  ) {}

  async of(userId: string): Promise<MyInboxDto> {
    const workspaces = await openWorkspaces(this.prisma, userId);
    const counts = await this.messages.unreadIn(workspaces.map((w) => w.id));
    const rows = workspaces.map((w, index) => ({ workspaceId: w.id, name: w.name, unread: counts[index]!.unread, chats: counts[index]!.chats }));
    return { workspaces: rows, unread: rows.reduce((sum, row) => sum + row.unread, 0) };
  }
}
