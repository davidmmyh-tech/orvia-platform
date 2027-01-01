import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { AiRunner, type MediaOutcome, MediaRunner } from "@/modules/core/ai/ai.module";
import { pictureForPost, ROLES, splitPictures, withoutProduct } from "@/modules/core/team/team.module";
import { PICTURE_ACTION, PICTURE_ARTIST, PICTURE_SQUARE, type PictureError, pictureErrorOf, type PicturePlace, PICTURES_ACTION, pictureSize, picturesRequest, picturesSystemTurn } from "./drawn-picture-rules";
import { SitesEvent } from "./sites.events";

export interface DrawRequest {
  accountId: string;
  workspaceId: string;
  userId: string | null;
  brief: string;
  /** The person's own words. Never logged. */
  note: string | null;
  places: readonly PicturePlace[];
  /** The look of the template the pictures will be shown in (its `look`). */
  look: string;
  /** Ids of what the pictures are for, for the log. */
  about: Record<string, string>;
}
export interface Drawn {
  /** The file made for each place, by the place's key; a place whose picture was not made is not here. */
  files: Record<string, string>;
  credits: number;
  /** Why a picture is missing. Null: every one was made. */
  error: PictureError | null;
}

/**
 * The Designer's pictures for a store: its site (docs/features/sites/fill.md) and its custom
 * pages (docs/features/sites/custom-pages.md). It writes what each place's picture shows (one
 * call), and each picture is drawn, at the same time, into the workspace's files. They are
 * temporary like anything the team makes until whoever asked puts them in the store.
 */
@Injectable()
export class DrawnPictures {
  constructor(
    private readonly runner: AiRunner,
    private readonly media: MediaRunner,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DrawnPictures.name);
  }

  /** Whether a picture can be made now, as far as the switch and the provider go. */
  available(): Promise<boolean> {
    return this.media.available("image");
  }

  /** The writing of what each place's picture shows: the call `draw` starts with. */
  private writing(ask: Pick<DrawRequest, "brief" | "note" | "places" | "look">) {
    return { turns: [picturesSystemTurn(ask.brief), picturesRequest(ask)], maxOutputTokens: ROLES[PICTURE_ARTIST].maxOutputTokens };
  }

  /** The most `draw` may take, in credits: the writing and each picture. Null: no picture can be made now. */
  async credits(ask: Pick<DrawRequest, "workspaceId" | "brief" | "note" | "places" | "look">): Promise<number | null> {
    const drawn = async (place: PicturePlace) => (await this.media.quote({ kind: "image", ...pictureSize(place.ratio), inputs: 0, use: "store" })) ?? (await this.media.quote({ kind: "image", ...PICTURE_SQUARE, inputs: 0, use: "store" }));
    const parts = await Promise.all([this.runner.quote({ workspaceId: ask.workspaceId, role: PICTURE_ARTIST, ...this.writing(ask) }), ...ask.places.map(drawn)]);
    return parts.reduce<number | null>((sum, part) => (sum === null || part === null ? null : sum + part), 0);
  }

  /** Never throws: what could not be made is missing, with the first reason why. */
  async draw(ask: DrawRequest): Promise<Drawn> {
    let credits = 0;
    try {
      const started = await this.runner.start({
        accountId: ask.accountId,
        workspaceId: ask.workspaceId,
        action: PICTURES_ACTION,
        role: PICTURE_ARTIST,
        ...this.writing(ask),
        cache: "5m",
      });
      const outcome = await started.run(new AbortController().signal, () => undefined);
      credits = outcome.credits;
      if (outcome.status !== "complete" || outcome.text.trim() === "") return { files: {}, credits, error: "failed" };
      const described = splitPictures(outcome.text);

      const drawn = await Promise.all(
        ask.places.map(async (place, index): Promise<{ key: string; fileId: string | null; credits: number; error: PictureError | null }> => {
          const picture = pictureForPost(described, index + 1);
          if (!picture) return { key: place.key, fileId: null, credits: 0, error: "nothing_usable" };
          try {
            const made = await this.picture(ask, picture, pictureSize(place.ratio));
            return { key: place.key, fileId: made.file?.id ?? null, credits: made.credits, error: made.file ? null : pictureErrorOf(made.errorCode) };
          } catch (error) {
            return { key: place.key, fileId: null, credits: 0, error: this.reason(ask, error) };
          }
        }),
      );
      return {
        files: Object.fromEntries(drawn.flatMap((picture) => (picture.fileId ? [[picture.key, picture.fileId]] : []))),
        credits: credits + drawn.reduce((sum, picture) => sum + picture.credits, 0),
        error: drawn.find((picture) => picture.error !== null)?.error ?? null,
      };
    } catch (error) {
      return { files: {}, credits, error: this.reason(ask, error) };
    }
  }

  private reason(ask: DrawRequest, error: unknown): PictureError {
    if (error instanceof AppException) return pictureErrorOf(error.errorCode);
    this.logger.warn({ event: SitesEvent.pictureFailed, workspaceId: ask.workspaceId, ...ask.about, err: error }, "A picture for a store failed");
    return "failed";
  }

  /** One picture in its place's shape; an image model that does not take that shape draws it square. */
  private async picture(ask: DrawRequest, { prompt, title }: { prompt: string; title?: string }, size: { width: number; height: number }): Promise<MediaOutcome> {
    const start = (shape: { width: number; height: number }) =>
      this.media.start({ kind: "image", accountId: ask.accountId, workspaceId: ask.workspaceId, userId: ask.userId, action: PICTURE_ACTION, use: "store", role: PICTURE_ARTIST, name: title, prompt: withoutProduct(prompt), ...shape, format: "png" });
    try {
      return await (await start(size)).run();
    } catch (error) {
      if (size.width === size.height || !(error instanceof AppException) || error.errorCode !== "validation_failed") throw error;
      return (await start(PICTURE_SQUARE)).run();
    }
  }
}
