import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { AiMediaModel, Prisma } from "@/generated/prisma/client";
import { StaffAlerts } from "@/infra/alerts/alerts.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { isSoundKind, MEDIA_MODEL, type MediaKind, type MediaModelFacts, type MediaPrice, type MediaSlot, type MediaVoice } from "@/infra/providers/media/media.port";
import { ProviderError } from "@/infra/providers/provider-error";
import { AI_SETTING_ID, utcDay } from "./ai-gate";
import { AiEvent } from "./ai.events";

/** Every kind a media model does: the files, a video's sound (music, a voice), then a person's recording written down. */
export const MEDIA_KINDS = ["image", "model3d", "video", "music", "speech", "transcript"] as const satisfies readonly MediaKind[];
export type MediaFactsRead = { status: "skipped" } | { status: "read"; facts: AiMediaModel; changed: boolean } | { status: "failed"; errorCode: string };

/** After a failed first reading of a model, the next try waits this long. */
const RETRY_AFTER_MS = 60_000;
const SETTING_FIELD = { image: "imageModel", model3d: "model3dModel", video: "videoModel", music: "musicModel", speech: "speechModel", transcript: "transcriptModel" } as const satisfies Record<MediaKind, string>;

/**
 * The prices as they are compared from one reading to the next: the amounts and what narrows them,
 * not the provider's words. Fields are written in one order: the database does not keep theirs.
 */
const priceKey = (prices: MediaPrice[]): string =>
  JSON.stringify(prices.map((p) => [p.microUsd, p.unit, p.extra, p.measured, p.mode, p.quality, p.maxMegapixels, p.aboveMegapixels, p.megapixels, p.after]));
const highest = (prices: MediaPrice[]): number => prices.reduce((most, price) => Math.max(most, price.microUsd), 0);

/** A stored row as the port's facts, for the hold and for building a request. */
export function factsOf(row: AiMediaModel): MediaModelFacts {
  return {
    model: row.model,
    kind: row.kind as MediaKind,
    prices: row.prices as unknown as MediaPrice[],
    qualities: row.qualities,
    size: row.sizeMin !== null && row.sizeMax !== null ? { min: row.sizeMin, max: row.sizeMax, step: row.sizeStep ?? 1 } : null,
    seconds: row.secondsMin !== null && row.secondsMax !== null ? { min: row.secondsMin, max: row.secondsMax } : null,
    maxInputs: row.maxInputs,
    lastFrame: row.lastFrame,
    takesPrompt: row.takesPrompt,
    materials: row.materials,
    voices: row.voices as unknown as MediaVoice[],
    textMax: row.textMax,
    profile: row.profile as Record<string, unknown>,
  };
}

/**
 * What the media models in use cost and accept (docs/features/ai-media.md, Cost): read from the
 * provider, kept in one row per model, read again every day. A changed price alerts staff. Holds
 * use the row; staff never type a price.
 */
@Injectable()
export class AiMediaModels {
  private readonly failedAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly alerts: StaffAlerts,
    @Inject(MEDIA_MODEL) private readonly provider: MediaSlot,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiMediaModels.name);
  }

  /**
   * The model that makes this kind: the one staff chose, else the provider's default. A sound kind
   * (music, a voice) has no default: null until staff choose one. Null with no provider.
   */
  async model(kind: MediaKind): Promise<string | null> {
    if (!this.provider) return null;
    const setting = await this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID }, select: { imageModel: true, model3dModel: true, videoModel: true, musicModel: true, speechModel: true, transcriptModel: true } });
    return setting?.[SETTING_FIELD[kind]] ?? (isSoundKind(kind) ? null : this.provider.defaultModels[kind]);
  }

  /** The facts of the model that makes this kind, when one is chosen and can be read. Null otherwise. */
  async factsFor(kind: MediaKind): Promise<MediaModelFacts | null> {
    const model = await this.model(kind);
    const row = model ? await this.ensure(model) : null;
    return row && row.kind === kind ? factsOf(row) : null;
  }

  current(model: string): Promise<AiMediaModel | null> {
    return this.prisma.aiMediaModel.findUnique({ where: { model } });
  }

  /**
   * The model's row: the one kept, else read now (a model nobody has used yet). Null when it
   * cannot be read; the next try waits a minute, so a provider that is down is not asked on every request.
   */
  async ensure(model: string): Promise<AiMediaModel | null> {
    const row = await this.current(model);
    if (row) return row;
    const failed = this.failedAt.get(model);
    const waited = failed === undefined ? RETRY_AFTER_MS : this.clock.now().getTime() - failed;
    if (waited >= 0 && waited < RETRY_AFTER_MS) return null;
    const read = await this.read(model, { alert: false });
    if (read.status === "read") return read.facts;
    this.failedAt.set(model, this.clock.now().getTime());
    return null;
  }

  /** Reads the models in use, one of each kind. The daily job, and staff from the admin. */
  async refresh(): Promise<Record<MediaKind, MediaFactsRead>> {
    const read = async (kind: MediaKind): Promise<MediaFactsRead> => {
      const model = await this.model(kind);
      return model ? this.read(model, { alert: true }) : { status: "skipped" };
    };
    return { image: await read("image"), model3d: await read("model3d"), video: await read("video"), music: await read("music"), speech: await read("speech"), transcript: await read("transcript") };
  }

  /**
   * Reads one model and keeps what it says. A price that differs from the row alerts staff. A failed
   * reading keeps the row; with `alert` it alerts staff, once a day. With `rethrow`, a ProviderError
   * is thrown on, for a caller that wants to know why.
   */
  async read(model: string, options: { alert: boolean; rethrow?: boolean }): Promise<MediaFactsRead> {
    const provider = this.provider;
    if (!provider) return { status: "skipped" };
    const now = this.clock.now();
    let read: MediaModelFacts;
    try {
      read = await provider.facts(model);
    } catch (err) {
      const errorCode = err instanceof ProviderError ? err.errorCode : "ai_rates_error";
      if (!(err instanceof ProviderError)) this.logger.error({ event: AiEvent.ratesReadFailed, provider: provider.name, model, err }, "Media model not read");
      if (options.rethrow && err instanceof ProviderError) throw err;
      if (options.alert) await this.alerts.raise({ kind: "ai_rates_unreadable", key: `ai_rates_unreadable:${model}:${utcDay(now).name}`, detail: { provider: provider.name, model, errorCode } });
      return { status: "failed", errorCode };
    }

    const before = await this.current(model);
    const data = {
      provider: provider.name,
      kind: read.kind,
      prices: read.prices as unknown as Prisma.InputJsonValue,
      qualities: read.qualities,
      sizeMin: read.size?.min ?? null,
      sizeMax: read.size?.max ?? null,
      sizeStep: read.size?.step ?? null,
      secondsMin: read.seconds?.min ?? null,
      secondsMax: read.seconds?.max ?? null,
      maxInputs: read.maxInputs,
      lastFrame: read.lastFrame,
      takesPrompt: read.takesPrompt,
      materials: read.materials,
      voices: read.voices as unknown as Prisma.InputJsonValue,
      textMax: read.textMax,
      profile: read.profile as Prisma.InputJsonValue,
      fetchedAt: now,
    };
    const changed = before !== null && priceKey(before.prices as unknown as MediaPrice[]) !== priceKey(read.prices);
    const facts = await this.prisma.aiMediaModel.upsert({ where: { model }, create: { model, ...data, changedAt: now }, update: { ...data, ...(changed ? { changedAt: now } : {}) } });
    this.failedAt.delete(model);
    if (changed) {
      await this.alerts.raise({
        kind: "ai_media_price_changed",
        key: `ai_media_price_changed:${model}:${now.toISOString()}`,
        detail: { provider: provider.name, model, kind: read.kind, highestBefore: highest(before.prices as unknown as MediaPrice[]), highestAfter: highest(read.prices), prices: read.prices.length },
      });
    }
    this.logger.info({ event: AiEvent.ratesRead, provider: provider.name, model, kind: read.kind, changed, prices: read.prices.length }, "Media model read");
    return { status: "read", facts, changed };
  }
}
