import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderError } from "@/infra/providers/provider-error";
import { FILE_STORAGE, type FileStorage, StorageErrorCode } from "@/infra/providers/storage/file-storage.port";
import { manages } from "@/modules/core/accounts/accounts.module";
import { DashboardLinks } from "@/modules/core/auth/auth.module";
import { BrandKits } from "@/modules/core/brand/brand.module";
import { Briefs, BusinessDetails } from "@/modules/core/brief/brief.module";
import { ProductExport } from "@/modules/core/commerce/commerce.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { EXPORT_KEEP_MS } from "./account-exports";
import { type ArchiveEntry, zipStream } from "./export-archive";
import { ExportsEvent } from "./exports.events";

/** The export's layout: change only with a version bump, people may parse it. */
export const EXPORT_VERSION = 7;

/** Files read from the database at a time while the ZIP is written. */
const FILES_PAGE = 200;

const errorCodeOf = (error: unknown) => (error instanceof ProviderError ? error.errorCode : "export_failed");

/**
 * Builds an account's export: one ZIP, written to storage as a stream. `data.json` holds what
 * the database knows; `files/<workspaceId>/` holds every file the account's workspaces keep,
 * named by its id (thumbnails are left out: they are made from the files);
 * `products/<workspaceId>.csv` holds the products of each workspace's store. No password hashes,
 * tokens or session data. Run by the worker; safe to run twice (the ZIP is written whole, over
 * the last try).
 */
@Injectable()
export class ExportBuilder {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly briefs: Briefs,
    private readonly details: BusinessDetails,
    private readonly brands: BrandKits,
    private readonly products: ProductExport,
    private readonly notifications: Notifications,
    private readonly links: DashboardLinks,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ExportBuilder.name);
  }

  /** `lastTry`: a failure now marks the export failed; otherwise it goes back to queued for the next try. */
  async build(exportId: string, lastTry = true): Promise<void> {
    const row = await this.prisma.accountExport.findUnique({ where: { id: exportId } });
    // Gone (replaced, or its account was deleted) or already built.
    if (!row || row.status === "ready") return;
    const started = this.clock.now();
    await this.prisma.accountExport.update({ where: { id: exportId }, data: { status: "building", attempts: { increment: 1 }, errorCode: null } });
    const log = { exportId, accountId: row.accountId, attempt: row.attempts + 1 };
    try {
      const counts = { files: 0, missing: 0 };
      const sizeBytes = await this.storage.putStream(row.storageKey, zipStream(this.entries(row.accountId, started, counts), started));
      const finishedAt = this.clock.now();
      const expiresAt = new Date(finishedAt.getTime() + EXPORT_KEEP_MS);
      // The row may have gone while the ZIP was written: its blob is then removed by the nightly check.
      const { count } = await this.prisma.accountExport.updateMany({
        where: { id: exportId },
        data: { status: "ready", sizeBytes, fileCount: counts.files, missingCount: counts.missing, finishedAt, expiresAt, errorCode: null },
      });
      this.logger.info({ ...log, event: ExportsEvent.built, bytes: sizeBytes, files: counts.files, missing: counts.missing, durationMs: finishedAt.getTime() - started.getTime() }, "Account export built");
      if (count > 0) await this.tellRequester(row.accountId, row.requestedById, exportId, expiresAt);
    } catch (error) {
      const errorCode = errorCodeOf(error);
      await this.prisma.accountExport.updateMany({
        where: { id: exportId },
        data: lastTry ? { status: "failed", errorCode, finishedAt: this.clock.now() } : { status: "queued", errorCode },
      });
      if (lastTry) this.logger.error({ ...log, event: ExportsEvent.failed, errorCode }, "Account export failed");
      else this.logger.warn({ ...log, event: ExportsEvent.retrying, errorCode }, "Account export failed, retrying");
      throw error;
    }
  }

  /** The files first, then `data.json`, which says which of them could not be read. */
  private async *entries(accountId: string, now: Date, counts: { files: number; missing: number }): AsyncGenerator<ArchiveEntry> {
    const account = await this.prisma.account.findUniqueOrThrow({
      where: { id: accountId },
      select: {
        id: true,
        createdAt: true,
        workspaces: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, createdAt: true } },
        members: {
          orderBy: { createdAt: "asc" },
          select: { role: true, createdAt: true, user: { select: { name: true, email: true } }, workspaces: { select: { workspaceId: true } } },
        },
        invites: { orderBy: { createdAt: "asc" }, select: { email: true, createdAt: true, expiresAt: true, workspaces: { select: { workspaceId: true } } } },
      },
    });
    const workspaceIds = account.workspaces.map((w) => w.id);

    const files: Array<Record<string, unknown>> = [];
    let after: string | undefined;
    for (;;) {
      const page = await this.prisma.workspaceFile.findMany({
        where: { workspaceId: { in: workspaceIds }, status: "ready", kind: { not: "variant" } },
        orderBy: { id: "asc" },
        take: FILES_PAGE,
        ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        select: { id: true, workspaceId: true, kind: true, storageKey: true, originalName: true, description: true, mimeType: true, sizeBytes: true, width: true, height: true, logoSlot: true, photoLabel: true, productId: true, createdAt: true },
      });
      if (page.length === 0) break;
      after = page.at(-1)!.id;
      for (const { storageKey, originalName, ...file } of page) {
        const path = `files/${file.workspaceId}/${storageKey.slice(storageKey.lastIndexOf("/") + 1)}`;
        try {
          const blob = await this.storage.get(storageKey);
          files.push({ ...file, name: originalName, path });
          counts.files += 1;
          yield { path, body: blob.stream };
        } catch (error) {
          // A row whose blob is gone: said in data.json, and the export goes on. Storage that is down stops it.
          if (!(error instanceof ProviderError && error.errorCode === StorageErrorCode.notFound)) throw error;
          files.push({ ...file, name: originalName, path: null, missing: true });
          counts.missing += 1;
        }
      }
    }

    // Each store's products, as the dashboard's own download gives them (commerce/catalog.md, Exporting products).
    const products: Array<{ workspaceId: string; path: string }> = [];
    for await (const { workspaceId, body } of this.products.forAccount(workspaceIds)) {
      const path = `products/${workspaceId}.csv`;
      products.push({ workspaceId, path });
      yield { path, body };
    }

    const data = {
      exportVersion: EXPORT_VERSION,
      exportedAt: now.toISOString(),
      account: { id: account.id, createdAt: account.createdAt },
      workspaces: account.workspaces,
      members: account.members.map((m) => ({
        name: m.user.name,
        email: m.user.email,
        role: m.role,
        joinedAt: m.createdAt,
        // The owner and admins open every workspace.
        workspaceIds: manages(m.role) ? workspaceIds : m.workspaces.map((w) => w.workspaceId),
      })),
      // Each workspace's brief as saved (workspace-brief.md): null sections were never filled in.
      briefs: await this.briefs.exportFor(workspaceIds),
      // Each workspace's business details as typed, the address too while it is private (business-details.md); a workspace with none is left out.
      businessDetails: await this.details.exportFor(workspaceIds),
      // Each workspace's colours and fonts (brand-assets.md).
      brands: await this.brands.exportFor(workspaceIds),
      // Where each store's products are in this ZIP; a workspace whose store has none is left out.
      products,
      // Every file of the account's workspaces; `path` is where it is in this ZIP.
      files,
      invites: account.invites.map((i) => ({ email: i.email, sentAt: i.createdAt, expiresAt: i.expiresAt, workspaceIds: i.workspaces.map((w) => w.workspaceId) })),
    };
    yield { path: "data.json", body: Buffer.from(JSON.stringify(data, null, 2)) };
  }

  /** The email with the link. The person who asked may be gone by now: then nobody is told. */
  private async tellRequester(accountId: string, userId: string | null, exportId: string, expiresAt: Date): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, locale: true } });
    if (!user) return;
    await this.notifications.send(
      { template: "export_ready", to: user.email, locale: user.locale, params: { name: user.name, link: this.links.accountExport(accountId), expiresOn: expiresAt.toISOString() } },
      `export-ready-${exportId}`,
    );
  }
}
