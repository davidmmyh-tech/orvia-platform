import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { FILE_STORAGE, type FileStorage } from "@/infra/providers/storage/file-storage.port";
import { Files, logoIcon, sharePicture, UnreadableImage, webpAtWidths } from "@/modules/core/files/files.module";
import { iconName, LOGO_ICON_SIZES, planSync, publicKey, SHARE_PICTURE, VIDEO_COPY, type WantedPicture, wantedPictures, widthName, widthsFor } from "./public-picture-rules";
import { StoreChanges } from "./store-changes";
import { SitesEvent } from "./sites.events";
import { StoreSites } from "./store-sites";

/**
 * The worker's part of a store's public pictures (docs/features/sites/pictures.md). A file is
 * private and stays so; what a public store's pages show is copied, in set sizes, under the
 * storage's public folder, where the sites app serves it with no check and no call to the API.
 * A sync makes the copies that are missing and removes those nothing shows any more: all of them
 * when the store stops being public. The copies are made by resizing, not by a model, and are not
 * counted against the account's storage: they are not its files. A video the store shows is
 * copied too: the file as it is, sent as a stream and never held whole in memory, and its poster
 * in the pictures' widths.
 */
/** One copy to make: its name on a page, where it is kept, and the writing of it. */
interface Copy {
  name: string;
  key: string;
  write: () => Promise<void>;
}

@Injectable()
export class StorePictures {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sites: StoreSites,
    private readonly files: Files,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    private readonly changes: StoreChanges,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorePictures.name);
  }

  /** One store, brought in line. Safe to run twice at once and again after a failure: a copy written twice is the same bytes at the same key. */
  async sync(storeId: string): Promise<{ made: number; removed: number }> {
    const store = await this.prisma.store.findUnique({ where: { id: storeId }, select: { id: true, slug: true, workspaceId: true } });
    // Deleted meanwhile: its rows went with it, and the nightly check removes the blobs.
    if (!store) return { made: 0, removed: 0 };
    const shown = await this.sites.shownPictures(storeId);
    const rows = await this.prisma.storePublicPicture.findMany({ where: { storeId } });
    const plan = planSync(wantedPictures(shown), rows);

    let made = 0;
    for (const picture of plan.make) {
      const copies = await this.make(store.workspaceId, storeId, picture, shown.background);
      // No such picture any more, or one that cannot be read: the page shows it through the API, or not at all.
      if (!copies) continue;
      const data = { version: picture.version, names: copies.map((copy) => copy.name), keys: copies.map((copy) => copy.key), madeAt: this.clock.now() };
      const before = rows.find((row) => row.fileId === picture.fileId);
      // The keys are recorded before the blobs are written, as for every file: the nightly check never meets a
      // copy no row names. Nothing is offered yet: the names and the version change only once the copies exist.
      const claimed = [...new Set([...(before?.keys ?? []), ...data.keys])];
      await this.prisma.storePublicPicture.upsert({
        where: { storeId_fileId: { storeId, fileId: picture.fileId } },
        create: { storeId, fileId: picture.fileId, version: "", names: [], keys: claimed, madeAt: data.madeAt },
        update: { keys: claimed },
      });
      for (const copy of copies) await copy.write();
      await this.prisma.$transaction(async (tx) => {
        // Another version's copies are removed once the row no longer names them.
        if (before) await tx.storageDeletion.createMany({ data: before.keys.filter((key) => !data.keys.includes(key)).map((storageKey) => ({ storageKey })) });
        await tx.storePublicPicture.upsert({ where: { storeId_fileId: { storeId, fileId: picture.fileId } }, create: { storeId, fileId: picture.fileId, ...data }, update: data });
      });
      made += 1;
    }
    for (const row of plan.remove) {
      await this.prisma.$transaction(async (tx) => {
        await tx.storageDeletion.createMany({ data: row.keys.map((storageKey) => ({ storageKey })) });
        await tx.storePublicPicture.delete({ where: { storeId_fileId: { storeId, fileId: row.fileId } } });
      });
    }
    if (made + plan.remove.length > 0) {
      this.logger.info({ event: SitesEvent.picturesSynced, storeId, made, removed: plan.remove.length }, "Store picture copies synced");
      // The store's pages name each picture's address: they are drawn again with the new ones.
      if (shown.public) await this.changes.send([await this.changes.write(this.prisma, storeId, { slugs: [store.slug] })]);
    }
    return { made, removed: plan.remove.length };
  }

  private async make(workspaceId: string, storeId: string, picture: WantedPicture, background: string): Promise<Copy[] | null> {
    const at = (name: string, bytes: Buffer): Copy => {
      const key = publicKey(storeId, picture.fileId, picture.version, name);
      return { name, key, write: () => this.storage.put(key, bytes) };
    };
    const video = (await this.files.videoFacts(workspaceId, [picture.fileId])).get(picture.fileId);
    if (video) {
      const key = publicKey(storeId, picture.fileId, picture.version, VIDEO_COPY);
      // The file as it is, from one storage stream into another: a video is never read whole here.
      const whole: Copy = { name: VIDEO_COPY, key, write: async () => void (await this.storage.putStream(key, (await this.files.open(workspaceId, picture.fileId)).stream)) };
      const poster = await this.files.videoPoster(workspaceId, picture.fileId);
      if (!poster) return [whole];
      try {
        return [...[...(await webpAtWidths(poster.bytes, widthsFor(video.poster?.width ?? null)))].map(([width, copy]) => at(widthName(width), copy.bytes)), whole];
      } catch (error) {
        if (!(error instanceof UnreadableImage)) throw error;
        // The video still plays; its poster is then asked for through the API.
        this.logger.warn({ event: SitesEvent.pictureUnreadable, storeId, fileId: picture.fileId }, "A store's video poster could not be read to make its public copies");
        return [whole];
      }
    }
    const file = await this.files.pictureBytes(workspaceId, picture.fileId);
    if (!file) return null;
    const size = (await this.files.pictureSizes(workspaceId, [picture.fileId])).get(picture.fileId);
    try {
      const copies = [...(await webpAtWidths(file.bytes, widthsFor(size?.width ?? null)))].map(([width, copy]) => at(widthName(width), copy.bytes));
      if (!picture.logo) return copies;
      // The tab's small icon keeps the logo's own transparency; the larger ones sit on the store's background, as a phone shows them.
      for (const side of LOGO_ICON_SIZES) copies.push(at(iconName(side), await logoIcon(file.bytes, side, side <= 32 ? null : background)));
      copies.push(at(SHARE_PICTURE.name, await sharePicture(file.bytes, SHARE_PICTURE.width, SHARE_PICTURE.height, background)));
      return copies;
    } catch (error) {
      if (!(error instanceof UnreadableImage)) throw error;
      this.logger.warn({ event: SitesEvent.pictureUnreadable, storeId, fileId: picture.fileId }, "A store's picture could not be read to make its public copies");
      return null;
    }
  }
}
