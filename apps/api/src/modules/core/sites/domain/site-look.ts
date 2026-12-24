import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { StoreLooks } from "@/modules/core/team/team.module";
import { templateOf } from "./site-rules";

/**
 * Tells the team what a workspace's store looks like (docs/features/sites/templates.md, The look):
 * the look of the template the store is drawn with, in the template's own words. Read each time a
 * picture is made, so a change of template is followed by the next picture.
 */
@Injectable()
export class SiteLook implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly looks: StoreLooks,
  ) {}

  onModuleInit(): void {
    this.looks.register(async (workspaceId) => {
      const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { templateKey: true } });
      return store ? templateOf(store.templateKey).look : null;
    });
  }
}
