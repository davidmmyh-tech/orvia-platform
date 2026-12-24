import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { assertWorkspaceInUse } from "@/modules/core/accounts/accounts.module";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { StaffAlerts } from "@/infra/alerts/alerts.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type ImageFormat, IMAGE_MIME, MEDIA_MODEL, MediaErrorCode, type MediaInput, type MediaKind, type MediaResult, type MediaSlot, type Model3dDetail } from "@/infra/providers/media/media.port";
import { ProviderError, ProviderErrorCode } from "@/infra/providers/provider-error";
import { Credits } from "@/modules/core/entitlements/entitlements.module";
import { Files, type WorkspaceFileDto } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { AiBalance } from "./ai-balance";
import { creditsFor } from "./ai-cost-rules";
import { AI_SETTING_ID, AiGate, type AiGateClosed, utcDay } from "./ai-gate";
import { AiMediaModels, factsOf } from "./ai-media-models";
import { aiUnavailable } from "./ai-runner";
import { AiEvent } from "./ai.events";
import { mediaAskProblem, mediaHoldOf, megapixelsOf } from "./media-cost-rules";

interface MediaActionBase {
  accountId: string;
  workspaceId: string;
  /** Who asked, kept on the file. Null for work no one person started. */
  userId: string | null;
  /** For the ledger and logs, for example `design.make`. */
  action: string;
  /** The role of the team the call is for, kept on its record (team-roles.md, The registry). Left out: work that is no role's. */
  role?: string;
  /** The file is a step on the way to a result: kept out of the workspace's files (Files.storeMade). */
  working?: boolean;
}
export interface ImageAction extends MediaActionBase {
  kind: "image";
  /** Never logged, never stored here. */
  prompt: string;
  width: number;
  height: number;
  format: ImageFormat;
  quality?: string;
  inputs?: MediaInput[];
  /** What is done to the picture between the model and the workspace's files (a business's logo put on it). It answers a picture of the same `format`; one that throws leaves nothing stored. */
  finish?: (bytes: Buffer) => Promise<Buffer>;
}
export interface Model3dAction extends MediaActionBase {
  kind: "model3d";
  prompt?: string;
  inputs?: MediaInput[];
  materials?: boolean;
  /** `preview`: the model's cheapest file. `full`: its detailed one. */
  detail?: Model3dDetail;
  /** The same number again asks for the same shape, where the model takes one. */
  seed?: number;
}
export type MediaAction = ImageAction | Model3dAction;

/** How a media action ended, and what it cost. The file is there only when it was made and kept. */
export interface MediaOutcome {
  status: "complete" | "failed";
  file: WorkspaceFileDto | null;
  credits: number;
  /** What the provider charged Orvistra, in millionths of a US dollar. */
  costMicroUsd: number;
  provider: string;
  model: string;
  /** Failed: a stable code, for logs and for choosing what to tell the person. */
  errorCode?: string;
}

/** A started action: credits are held. `run` makes the file, keeps it, then settles; it never throws. */
export interface MediaRun {
  provider: string;
  model: string;
  run(signal?: AbortSignal): Promise<MediaOutcome>;
}

const closed = () => new AppException(ErrorCode.ai_media_closed, HttpStatus.FORBIDDEN, "Designs and 3D models are off (flag ai_media)");
const GATE_CLOSED: Record<Exclude<AiGateClosed, null>, string> = { cap_unset: "The daily AI cap is not set", cap_reached: "The daily AI cap is reached", balance_empty: "The AI provider balance is empty" };
/** The provider says the key or the balance is the problem: the balance is read again at once. */
const ACCOUNT_CODES = new Set<string>([ProviderErrorCode.authFailed, MediaErrorCode.balanceEmpty]);
/** A request the model did not take, or a file that was not what was asked: a fault on our side or the provider's, for staff. */
const FAULT_CODES = new Set<string>([ProviderErrorCode.invalidRequest, MediaErrorCode.modelMissing, MediaErrorCode.badFile]);
/** Made at the provider, so it cost Orvistra, even though the person got nothing. */
const STORE_FAILED = "media_not_stored";

/**
 * Makes pictures and 3D models (docs/features/ai-media.md): checks the switch, that a provider is
 * set, the model's prices are known, staff set what a credit covers and the gate is open; holds the most the file may cost; makes it; stores it in the workspace's files, temporary until someone saves it;
 * then charges what it really cost and gives the rest back. One action makes one file.
 */
@Injectable()
export class MediaRunner {
  constructor(
    @Inject(MEDIA_MODEL) private readonly provider: MediaSlot,
    private readonly prisma: PrismaService,
    private readonly credits: Credits,
    private readonly gate: AiGate,
    private readonly models: AiMediaModels,
    private readonly files: Files,
    private readonly flags: FeatureFlags,
    private readonly balance: AiBalance,
    private readonly alerts: StaffAlerts,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MediaRunner.name);
  }

  /** Whether a file of this kind can be made now, as far as the switch, the provider, the prices and the gate go. */
  async available(kind: MediaKind): Promise<boolean> {
    if (!(await this.flags.isEnabled("ai_media"))) return false;
    return (await this.ready(kind)).ok && (await this.gate.state()).closed === null;
  }

  /** What the model in use for a kind takes: how many pictures a request may send, and whether it can be asked in words. Null: none can be made now. */
  async limits(kind: MediaKind): Promise<{ maxInputs: number; takesPrompt: boolean } | null> {
    if (!(await this.flags.isEnabled("ai_media"))) return null;
    const ready = await this.ready(kind);
    if (!ready.ok || (await this.gate.state()).closed !== null) return null;
    const { maxInputs, takesPrompt } = factsOf(ready.row);
    return { maxInputs, takesPrompt };
  }

  /**
   * Starts an action. Refused before anything is sent or held: `ai_media_closed` (the switch),
   * `ai_unavailable` (no provider, no prices, the gate), `validation_failed` (a request the model
   * cannot make), `plan_required` or `credits_exhausted`.
   */
  async start(input: MediaAction): Promise<MediaRun> {
    if (!(await this.flags.isEnabled("ai_media"))) throw closed();
    const ready = await this.ready(input.kind);
    if (!ready.ok) throw aiUnavailable(ready.why);
    const gateClosed = await this.gate.closed();
    if (gateClosed) throw aiUnavailable(GATE_CLOSED[gateClosed]);
    const { provider, row, creditMicroUsd } = ready;
    const facts = factsOf(row);

    const inputs = input.inputs?.length ?? 0;
    const problem = mediaAskProblem(facts, input.kind === "image" ? { width: input.width, height: input.height, quality: input.quality, inputs, prompt: input.prompt.trim() !== "" } : { inputs, prompt: (input.prompt ?? "").trim() !== "" });
    if (problem) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The model cannot make this request", [problem]);
    // No check of storage: a made file is temporary and counts only once it is saved (files-and-storage.md).
    const megapixels = input.kind === "image" ? megapixelsOf(input.width, input.height) : null;

    const holdMicroUsd = mediaHoldOf(facts.prices, { megapixels, inputs, quality: input.kind === "image" ? (input.quality ?? null) : null });
    // No credits are spent in a locked workspace (renewing-lines.md), whoever asks: a request or the worker.
    await assertWorkspaceInUse(this.prisma, input.workspaceId);
    const hold = await this.credits.hold(input.accountId, creditsFor(holdMicroUsd, creditMicroUsd), input.action);

    return {
      provider: provider.name,
      model: row.model,
      run: async (signal) => {
        let made: MediaResult | null = null;
        let file: WorkspaceFileDto | null = null;
        let errorCode: string | undefined;
        let vendorCode: string | undefined;
        try {
          made =
            input.kind === "image"
              ? await provider.generateImage({ model: row.model, profile: facts.profile, prompt: input.prompt, width: input.width, height: input.height, format: input.format, quality: input.quality, inputs: input.inputs, signal })
              : await provider.generate3d({ model: row.model, profile: facts.profile, prompt: facts.takesPrompt ? input.prompt : undefined, inputs: input.inputs, materials: facts.materials ? input.materials : undefined, detail: input.detail, seed: input.seed, signal });
        } catch (error) {
          errorCode = error instanceof ProviderError ? error.errorCode : "ai_error";
          vendorCode = error instanceof ProviderError ? error.vendorCode : undefined;
          if (!(error instanceof ProviderError)) this.logger.error({ event: AiEvent.mediaFailed, accountId: input.accountId, action: input.action, err: error }, "Media action failed");
        }
        // What the provider charged; when it gave no number, the price that was held.
        const costMicroUsd = made ? (made.costMicroUsd ?? holdMicroUsd) : 0;
        if (made) {
          try {
            const bytes = input.kind === "image" && input.finish ? await input.finish(made.file.bytes) : made.file.bytes;
            file = await this.files.storeMade({ workspaceId: input.workspaceId, userId: input.userId, working: input.working, bytes, type: input.kind === "image" ? (IMAGE_MIME[input.format].mimeType as "image/png") : "model/gltf-binary" });
          } catch (err) {
            errorCode = STORE_FAILED;
            this.logger.error({ event: AiEvent.mediaNotStored, accountId: input.accountId, workspaceId: input.workspaceId, action: input.action, taskId: made.taskId, costMicroUsd, errorCode: err instanceof AppException ? err.errorCode : "unknown", ...(err instanceof AppException ? {} : { err }) }, "A made file was not kept");
          }
        }

        // The person pays only for a file they got. One that was made and then not kept is Orvistra's cost.
        const status = file ? ("complete" as const) : ("failed" as const);
        const asked = file ? creditsFor(costMicroUsd, creditMicroUsd) : 0;
        const costSource = !made ? "none" : made.costMicroUsd === null ? "rates" : "provider";
        const taken = await this.credits.settle(hold, { credits: asked, detail: { status, costMicroUsd, costSource, provider: provider.name, model: row.model, taskId: made?.taskId ?? null, fileId: file?.id ?? null } });
        const credits = hold.unlimited ? asked : taken;
        const outcome: MediaOutcome = { status, file, credits, costMicroUsd, provider: provider.name, model: row.model, errorCode };

        await this.record(input, outcome, { taskId: made?.taskId ?? null, holdMicroUsd, holdCredits: hold.amount, costSource });
        await this.gate.spent(costMicroUsd);
        await this.afterwards(outcome, holdMicroUsd, vendorCode);
        this.logger.info(
          { event: file ? AiEvent.mediaMade : AiEvent.mediaFailed, accountId: input.accountId, workspaceId: input.workspaceId, action: input.action, kind: input.kind, status, fileId: file?.id ?? null, sizeBytes: file?.sizeBytes ?? null, credits, costMicroUsd, costSource, provider: provider.name, model: row.model, errorCode },
          "Media action ended",
        );
        return outcome;
      },
    };
  }

  /** One row per call, with numbers only. Never throws: the action already ran and is settled. */
  private async record(input: MediaAction, outcome: MediaOutcome, extra: { taskId: string | null; holdMicroUsd: number; holdCredits: number; costSource: string }): Promise<void> {
    try {
      await this.prisma.aiCall.create({
        data: {
          taskId: extra.taskId,
          action: input.action,
          role: input.role ?? null,
          kind: input.kind,
          accountId: input.accountId,
          workspaceId: input.workspaceId,
          provider: outcome.provider,
          model: outcome.model,
          status: outcome.status,
          finish: null,
          errorCode: outcome.errorCode ?? null,
          holdMicroUsd: extra.holdMicroUsd,
          holdCredits: extra.holdCredits,
          costMicroUsd: outcome.costMicroUsd,
          costSource: extra.costSource,
          credits: outcome.credits,
          inputEstimate: 0,
          inputTokens: 0,
          outputTokens: 0,
          cachedTokens: 0,
          cacheWriteTokens: 0,
          reasoningTokens: 0,
          rateInput: 0,
          rateOutput: 0,
          createdAt: this.clock.now(),
        },
      });
    } catch (err) {
      this.logger.error({ event: AiEvent.callNotRecorded, accountId: input.accountId, action: input.action, err }, "AI call not recorded");
    }
  }

  /** What staff need to hear about. Never throws. */
  private async afterwards(outcome: MediaOutcome, holdMicroUsd: number, vendorCode: string | undefined): Promise<void> {
    try {
      const day = utcDay(this.clock.now()).name;
      if (outcome.costMicroUsd > holdMicroUsd) {
        await this.alerts.raise({ kind: "ai_cost_above_hold", key: `ai_cost_above_hold:${outcome.model}:${day}`, detail: { provider: outcome.provider, model: outcome.model, holdMicroUsd, costMicroUsd: outcome.costMicroUsd } });
      }
      if (outcome.errorCode && ACCOUNT_CODES.has(outcome.errorCode)) {
        await this.balance.check();
      } else if (outcome.errorCode && (FAULT_CODES.has(outcome.errorCode) || outcome.errorCode === STORE_FAILED)) {
        await this.alerts.raise({ kind: "ai_call_refused", key: `ai_call_refused:${outcome.model}:${outcome.errorCode}:${day}`, detail: { provider: outcome.provider, model: outcome.model, errorCode: outcome.errorCode, vendorCode: vendorCode ?? null } });
      }
    } catch (err) {
      this.logger.error({ event: AiEvent.mediaFailed, err }, "Media follow-up failed");
    }
  }

  private async ready(kind: MediaKind): Promise<{ ok: true; provider: NonNullable<MediaSlot>; row: NonNullable<Awaited<ReturnType<AiMediaModels["ensure"]>>>; creditMicroUsd: number } | { ok: false; why: string }> {
    const provider = this.provider;
    if (!provider) return { ok: false, why: "No media provider is configured (AI_MEDIA_PROVIDER=disabled)" };
    const setting = await this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID }, select: { creditMicroUsd: true } });
    if (!setting?.creditMicroUsd) return { ok: false, why: "What one credit covers is not set" };
    const model = await this.models.model(kind);
    const row = model ? await this.models.ensure(model) : null;
    if (!row || row.kind !== kind) return { ok: false, why: "The model's prices could not be read" };
    return { ok: true, provider, row, creditMicroUsd: setting.creditMicroUsd };
  }
}
