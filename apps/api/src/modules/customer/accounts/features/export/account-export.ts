import { Injectable } from "@nestjs/common";
import { strToU8, zipSync } from "fflate";
import { PrismaService } from "@/infra/database/prisma.service";
import { manages } from "@/modules/core/accounts/accounts.module";
import { Briefs } from "@/modules/core/brief/brief.module";

/** The export's layout: change only with a version bump, people may parse it. */
export const EXPORT_VERSION = 2;

/**
 * One ZIP: `data.json` and a `files/` folder for every file the account's work holds, by
 * workspace (deleting-accounts-and-users.md, Export). Today the account holds no files. A feature
 * that stores files adds them here (and to the purge), with a test. No password hashes, tokens
 * or session data.
 */
@Injectable()
export class AccountExport {
  constructor(
    private readonly prisma: PrismaService,
    private readonly briefs: Briefs,
  ) {}

  async build(accountId: string, now: Date): Promise<Uint8Array> {
    const account = await this.prisma.account.findUniqueOrThrow({
      where: { id: accountId },
      select: {
        id: true,
        billingCountry: true,
        currency: true,
        createdAt: true,
        workspaces: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, createdAt: true } },
        members: {
          orderBy: { createdAt: "asc" },
          select: { role: true, createdAt: true, user: { select: { name: true, email: true } }, workspaces: { select: { workspaceId: true } } },
        },
        invites: { orderBy: { createdAt: "asc" }, select: { email: true, createdAt: true, expiresAt: true, workspaces: { select: { workspaceId: true } } } },
      },
    });

    const data = {
      exportVersion: EXPORT_VERSION,
      exportedAt: now.toISOString(),
      account: { id: account.id, billingCountry: account.billingCountry, currency: account.currency, createdAt: account.createdAt },
      workspaces: account.workspaces,
      members: account.members.map((m) => ({
        name: m.user.name,
        email: m.user.email,
        role: m.role,
        joinedAt: m.createdAt,
        // The owner and admins open every workspace.
        workspaceIds: manages(m.role) ? account.workspaces.map((w) => w.id) : m.workspaces.map((w) => w.workspaceId),
      })),
      // Each workspace's brief as saved (workspace-brief.md): null sections were never filled in.
      briefs: await this.briefs.exportFor(account.workspaces.map((w) => w.id)),
      invites: account.invites.map((i) => ({ email: i.email, sentAt: i.createdAt, expiresAt: i.expiresAt, workspaceIds: i.workspaces.map((w) => w.workspaceId) })),
    };

    const folders = Object.fromEntries(account.workspaces.map((w) => [`files/${w.id}/`, new Uint8Array(0)]));
    return zipSync({ "data.json": strToU8(JSON.stringify(data, null, 2)), "files/": new Uint8Array(0), ...folders }, { mtime: now });
  }
}
