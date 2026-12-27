import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { assertWorkspaceInUse } from "@/modules/core/accounts/accounts.module";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { StaffAlerts } from "@/infra/alerts/alerts.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type ImageFormat, IMAGE_MIME, JOIN_MAX, MEDIA_MODEL, MediaErrorCode, type MediaInput, type MediaKind, type MediaModelFacts, type MediaResult, type MediaSlot, type MediaVoice, type Model3dDetail, type SpeechLanguage, type TranscriptResult, VIDEO_MIME } from "@/infra/providers/media/media.port";
import { ProviderError, ProviderErrorCode } from "@/infra/providers/provider-error";
import { type CreditHold, Credits } from "@/modules/core/entitlements/entitlements.module";
import { Files, type WorkspaceFileDto } from "@/modules/core/files/files.module";
import { FeatureFlags, type FlagKey } from "@/modules/core/flags/flags.module";
import { AiBalance } from "./ai-balance";
import { creditsFor } from "./ai-cost-rules";
import { AI_SETTING_ID, AiGate, type AiGateClosed, utcDay } from "./ai-gate";
import { AiMediaModels, factsOf } from "./ai-media-models";
import { aiUnavailable } from "./ai-runner";
import { AiEvent } from "./ai.events";
import { mediaAskProblem, mediaHoldOf, megapixelsOf, musicHoldOf, pictureQuality, type PictureUse, speechHoldOf, transcriptHoldOf, videoResolutionFor } from "./media-cost-rules";
import { withoutWords } from "./picture-words-rules";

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
  /** What the file is called: its title, or what was asked for. Never logged. */
  name?: string;
}
export interface ImageAction extends MediaActionBase {
  kind: "image";
  /** What to draw. Never logged, never stored here. The rule that no words are drawn is sent after it (`PICTURE_WORDS_RULE`). */
  prompt: string;
  /** The picture is itself lettering (a logo drawn again): the rule about words is not sent, so `prompt` says what becomes of its letters. */
  lettering?: true;
  width: number;
  height: number;
  format: ImageFormat;
  /** What the picture is for: it decides the quality it is made at, and so its price (`pictureQuality`). */
  use: PictureUse;
  /** One of the model's own qualities, in place of the one its use is worth. */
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
/** A video's sound, as it is to be made (docs/features/videos.md, Sound): everything about it is decided before it reaches here. */
export interface VideoSoundAsk {
  /** The words the music is asked with: its mood and the rules of all music. Null: no music. Never logged, never stored here. */
  music: string | null;
  /** What a voice says, in which language, and the voice's key at the speech model (null: its first for the language). Null: no voice. The text is never logged, never stored here. */
  voice: { text: string; language: SpeechLanguage; voice: string | null } | null;
}
/** How one part of a video's sound came out. `off`: not asked for. `unavailable`: asked for, and no model is chosen that makes it. `failed`: it could not be made, and the video was kept without it. */
export type MediaSoundState = "on" | "off" | "unavailable" | "failed";
export interface MediaSoundOutcome {
  music: MediaSoundState;
  voice: MediaSoundState;
  /** The voice that spoke. Null: none did. */
  voiceKey: string | null;
}
/** One video (docs/features/videos.md): a clip per picture, then the clips joined in the order given, then its sound put on. */
export interface VideoAction extends MediaActionBase {
  kind: "video";
  /** 1 to 10 (`VIDEO_CLIPS_MAX`). Each is one picture, already cut to the video's shape, and the words for what moves in it; with `last`, the picture it moves to, where the model takes one (`limits("video").lastFrame`). A prompt is never logged, never stored here. */
  clips: { prompt: string; input: MediaInput; last?: MediaInput }[];
  /** Made to be moved through by a page's scroll (videos.md, A film played by the scroll): it always goes through the join's work, also one clip alone. */
  scrub?: boolean;
  /** How long each clip is, within the model's `seconds` (`limits("video")`). */
  seconds: number;
  /** The size of the finished video, in pixels: every clip is scaled to it when they are joined, and it is kept on the file. */
  width: number;
  height: number;
  /** What is shown before the video plays: a JPEG, PNG or WebP picture. The file's thumbnail is made from it. */
  poster: Buffer;
  /** One of the model's resolutions. Left out: the one that suits the size (`videoResolutionFor`). */
  resolution?: string;
  /** Its sound. Left out: silent. */
  sound?: VideoSoundAsk;
  /**
   * What is put on it by the same work that joins its clips, never by a model (videos.md, What goes
   * on a video): `overlay`, a see-through PNG of the video's size laid over every clip (the logo);
   * `ending`, a picture of the video's size shown after the last clip for its whole seconds (the
   * end card), which makes the video that much longer.
   */
  marks?: { overlay?: Buffer | null; ending?: { picture: Buffer; seconds: number } | null };
}
/** A video's sound made again (docs/features/videos.md, Sound): the video is one made before, kept without sound, and its clips are not made again. */
export interface VideoSoundAction extends MediaActionBase {
  kind: "video";
  /** The video without sound: an MP4 file. */
  video: Buffer;
  /** How long it is, in seconds, and its size in pixels: kept on the new file. */
  seconds: number;
  width: number;
  height: number;
  /** What is shown before it plays. */
  poster: Buffer;
  sound: VideoSoundAsk;
}
export type MediaAction = ImageAction | Model3dAction | VideoAction;
/** The most clips one video is made of: what one join takes. */
export const VIDEO_CLIPS_MAX = JOIN_MAX;
/** How many of a video's clips are being made at once. */
const CLIPS_AT_ONCE = 3;
/**
 * What is held for joining a video's clips, in millionths of a US dollar: 2 cents. The provider
 * bills the join by the memory and time it takes, which is not known beforehand; its own examples
 * cost under half a cent.
 */
export const VIDEO_JOIN_HOLD_MICRO_USD = 20_000;
/** What is held for putting a video's sound on it, in millionths of a US dollar: 2 cents, for the same reason as the join (the same tool, billed the same way). */
export const VIDEO_MIX_HOLD_MICRO_USD = 20_000;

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
  /** A video: the same video without sound, which its sound can be made again on. The file itself when it has no sound. Null when none was kept, and for a video's sound made again. Absent for the other kinds. */
  silent?: WorkspaceFileDto | null;
  /** A video: how its sound came out. Absent for the other kinds. */
  sound?: MediaSoundOutcome;
}

/** A started action: credits are held. `run` makes the file, keeps it, then settles; it never throws. */
export interface MediaRun {
  provider: string;
  model: string;
  run(signal?: AbortSignal): Promise<MediaOutcome>;
}

/** The switch each kind is under: videos have their own, because one costs far more than a picture. */
const FLAG = { image: "ai_media", model3d: "ai_media", video: "ai_video", music: "ai_video", speech: "ai_video", transcript: "ai_chat" } as const satisfies Record<MediaKind, FlagKey>;
const closed = (kind: MediaKind) =>
  kind === "video" ? new AppException(ErrorCode.ai_video_closed, HttpStatus.FORBIDDEN, "Videos are off (flag ai_video)") : new AppException(ErrorCode.ai_media_closed, HttpStatus.FORBIDDEN, "Designs and 3D models are off (flag ai_media)");
const GATE_CLOSED: Record<Exclude<AiGateClosed, null>, string> = { cap_unset: "The daily AI cap is not set", cap_reached: "The daily AI cap is reached", balance_empty: "The AI provider balance is empty" };
/** The provider says the key or the balance is the problem: the balance is read again at once. */
const ACCOUNT_CODES = new Set<string>([ProviderErrorCode.authFailed, MediaErrorCode.balanceEmpty]);
/** A request the model did not take, or a file that was not what was asked: a fault on our side or the provider's, for staff. */
const FAULT_CODES = new Set<string>([ProviderErrorCode.invalidRequest, MediaErrorCode.modelMissing, MediaErrorCode.badFile]);
/** Made at the provider, so it cost Orvistra, even though the person got nothing. */
const STORE_FAILED = "media_not_stored";

/** What a call of a video is for. */
type VideoStep = "clip" | "join" | "music" | "voice" | "mix";
/** One call to the provider for a video: a clip, the join, a part of its sound or the mix. `made` is null when it failed. */
interface VideoCall {
  step: VideoStep;
  /** The model that made it, when it is not the video's own (the music's, the voice's). */
  model?: string;
  made: MediaResult | null;
  /** What was held for this call. */
  holdMicroUsd: number;
  errorCode?: string;
  vendorCode?: string;
}
/** What a call cost: the provider's number, else what was held for it; nothing when it failed. */
const costOf = (call: VideoCall): number => (call.made ? (call.made.costMicroUsd ?? call.holdMicroUsd) : 0);
/** What one row of `ai_calls` says beyond the action itself. */
interface CallRecord {
  taskId: string | null;
  status: "complete" | "failed";
  errorCode: string | null;
  holdMicroUsd: number;
  holdCredits: number;
  costMicroUsd: number;
  costSource: string;
  credits: number;
  /** One of a video's calls that did not end it. Null: the call the action ended with. */
  step: VideoStep | null;
}
type Caller = (step: VideoStep, holdShare: number, make: () => Promise<MediaResult>, model?: string) => Promise<VideoCall>;
/** What of a video's sound is made, and with what. */
interface SoundPlan {
  music: { facts: MediaModelFacts; prompt: string; holdMicroUsd: number } | null;
  voice: { facts: MediaModelFacts; text: string; language: SpeechLanguage; voice: string; holdMicroUsd: number } | null;
  mixHoldMicroUsd: number;
  /** Everything held for the sound: its parts and the mix. */
  holdMicroUsd: number;
  /** How the sound stands before anything is made. */
  sound: MediaSoundOutcome;
}

/** A picture or a silent video, as its cost is asked for before it is (`MediaRunner.quote`). `last`: its clips are given the picture they end on; `scrub`: it is played by a scroll. */
export type MediaQuote =
  | { kind: "image"; width: number; height: number; inputs: number; use: PictureUse }
  | { kind: "video"; width: number; height: number; clips: number; seconds: number; last: boolean; scrub: boolean };

/** The most each clip of a video and the join of them may cost. */
function clipHoldsOf(facts: Pick<MediaModelFacts, "prices">, ask: { clips: number; last: boolean; marks: number; joined: boolean; resolution: string | undefined; seconds: number }): { clip: number; join: number } {
  return {
    clip: mediaHoldOf(facts.prices, { megapixels: null, inputs: ask.last ? 2 : 1, quality: ask.resolution ?? null, seconds: ask.seconds }),
    // More than one join takes is two calls of the tool: the clips, then what is put on them.
    join: ask.joined ? VIDEO_JOIN_HOLD_MICRO_USD * (ask.marks > 0 && ask.clips + ask.marks > VIDEO_CLIPS_MAX ? 2 : 1) : 0,
  };
}

/**
 * Makes pictures, 3D models and videos (docs/features/ai-media.md, videos.md): checks the switch, that a provider is
 * set, the model's prices are known, staff set what a credit covers and the gate is open; holds the most the file may cost; makes it; stores it in the workspace's files, temporary until someone saves it;
 * then charges what it really cost and gives the rest back. One action makes one file; a video's
 * file takes a call per clip, one to join them, one for its music, one for its voice and one to mix
 * them on, under one hold.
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
    if (!(await this.flags.isEnabled(FLAG[kind]))) return false;
    return (await this.ready(kind)).ok && (await this.gate.state()).closed === null;
  }

  /**
   * What the model in use for a kind takes: how many pictures a request may send, whether it can be
   * asked in words, and for a video how long one clip may be, in seconds (null for the other kinds).
   * Null: none can be made now.
   */
  async limits(kind: MediaKind): Promise<{ maxInputs: number; lastFrame: boolean; takesPrompt: boolean; seconds: { min: number; max: number } | null } | null> {
    if (!(await this.flags.isEnabled(FLAG[kind]))) return null;
    const ready = await this.ready(kind);
    if (!ready.ok || (await this.gate.state()).closed !== null) return null;
    const { maxInputs, lastFrame, takesPrompt, seconds } = factsOf(ready.row);
    return { maxInputs, lastFrame, takesPrompt, seconds };
  }

  /**
   * The most a picture or a silent video with nothing put on it may take, in credits, worked out
   * as its hold is: what a person is told before asking. Nothing is held or sent. Null: it cannot
   * be made now, or the model in use does not take it as asked.
   */
  async quote(ask: MediaQuote): Promise<number | null> {
    if (!(await this.flags.isEnabled(FLAG[ask.kind]))) return null;
    const ready = await this.ready(ask.kind);
    if (!ready.ok || (await this.gate.state()).closed !== null) return null;
    const facts = factsOf(ready.row);
    const { width, height } = ask;
    if (ask.kind === "image") {
      if (mediaAskProblem(facts, { width, height, inputs: ask.inputs, prompt: true })) return null;
      return creditsFor(mediaHoldOf(facts.prices, { megapixels: megapixelsOf(width, height), inputs: ask.inputs, quality: pictureQuality(facts.qualities, ask.use) ?? null, seconds: null }), ready.creditMicroUsd);
    }
    const resolution = videoResolutionFor(facts.qualities, width, height);
    if (mediaAskProblem(facts, { inputs: 1, prompt: true, seconds: ask.seconds, resolution })) return null;
    const { clip, join } = clipHoldsOf(facts, { clips: ask.clips, last: ask.last, marks: 0, joined: ask.clips > 1 || ask.scrub, resolution, seconds: ask.seconds });
    return creditsFor(clip * ask.clips + join, ready.creditMicroUsd);
  }

  /**
   * Starts an action. Refused before anything is sent or held: `ai_media_closed` (the switch; for a
   * video its own, `ai_video_closed`), `ai_unavailable` (no provider, no prices, the gate), `validation_failed` (a request the model
   * cannot make), `plan_required` or `credits_exhausted`.
   */
  async start(input: MediaAction): Promise<MediaRun> {
    if (input.kind === "video") return this.startVideo(input);
    if (!(await this.flags.isEnabled(FLAG[input.kind]))) throw closed(input.kind);
    const ready = await this.ready(input.kind);
    if (!ready.ok) throw aiUnavailable(ready.why);
    const gateClosed = await this.gate.closed();
    if (gateClosed) throw aiUnavailable(GATE_CLOSED[gateClosed]);
    const { provider, row, creditMicroUsd } = ready;
    const facts = factsOf(row);

    const inputs = input.inputs?.length ?? 0;
    const quality = input.kind === "image" ? (input.quality ?? pictureQuality(facts.qualities, input.use)) : undefined;
    const problem = mediaAskProblem(facts, input.kind === "image" ? { width: input.width, height: input.height, quality, inputs, prompt: input.prompt.trim() !== "" } : { inputs, prompt: (input.prompt ?? "").trim() !== "" });
    if (problem) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The model cannot make this request", [problem]);
    // No check of storage: a made file is temporary and counts only once it is saved (files-and-storage.md).
    const megapixels = input.kind === "image" ? megapixelsOf(input.width, input.height) : null;

    const holdMicroUsd = mediaHoldOf(facts.prices, { megapixels, inputs, quality: quality ?? null, seconds: null });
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
              ? await provider.generateImage({ model: row.model, profile: facts.profile, prompt: input.lettering ? input.prompt : withoutWords(input.prompt), width: input.width, height: input.height, format: input.format, quality, inputs: input.inputs, signal })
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
            file = await this.files.storeMade({ workspaceId: input.workspaceId, userId: input.userId, name: input.name, working: input.working, bytes, type: input.kind === "image" ? (IMAGE_MIME[input.format].mimeType as "image/png") : "model/gltf-binary" });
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

        await this.record(input, outcome, { taskId: made?.taskId ?? null, status, errorCode: errorCode ?? null, holdMicroUsd, holdCredits: hold.amount, costMicroUsd, costSource, credits, step: null });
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

  /**
   * Starts a video (docs/features/videos.md, Making it), refused for the same reasons as `start`.
   * One hold covers it whole: every clip at the dearest price a second its resolution can reach, the
   * join, and its sound (the music, the voice and the mix). `run` makes the clips a few at a time,
   * in order, joins them (one clip alone is the video), puts the sound on, stores the file with its
   * poster and settles what the provider said each call cost. A clip or a join that fails ends the
   * video as failed with that call's code: no more clips are started, and what was already made is
   * still charged and recorded. Sound never fails a video: with no model chosen for a part it is
   * made without that part (`unavailable`), and a part that could not be made is left out
   * (`failed`); `sound` on the outcome says which.
   */
  private async startVideo(input: VideoAction): Promise<MediaRun> {
    if (!(await this.flags.isEnabled(FLAG.video))) throw closed("video");
    const ready = await this.ready("video");
    if (!ready.ok) throw aiUnavailable(ready.why);
    const gateClosed = await this.gate.closed();
    if (gateClosed) throw aiUnavailable(GATE_CLOSED[gateClosed]);
    const { provider, row, creditMicroUsd } = ready;
    const facts = factsOf(row);

    const invalid = (field: string, rule: string) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The model cannot make this request", [{ field, rule }]);
    const count = input.clips.length;
    if (count < 1 || count > VIDEO_CLIPS_MAX) throw invalid("clips", count < 1 ? "isNotEmpty" : "too_many");
    for (const field of ["width", "height"] as const) if (!Number.isInteger(input[field]) || input[field] < 2) throw invalid(field, "isInt");
    const resolution = input.resolution ?? videoResolutionFor(facts.qualities, input.width, input.height);
    for (const clip of input.clips) {
      const problem = mediaAskProblem(facts, { inputs: 1, prompt: clip.prompt.trim() !== "", seconds: input.seconds, resolution });
      if (problem) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The model cannot make this request", [problem]);
      if (clip.last && !facts.lastFrame) throw invalid("clips", "last_not_taken");
    }

    const overlay = input.marks?.overlay ?? null;
    const ending = input.marks?.ending ?? null;
    const marks = (overlay ? 1 : 0) + (ending ? 1 : 0);
    // One clip alone is the video as it is; with something to put on it, it goes through the join's work too.
    const scrub = input.scrub ?? false;
    const joined = count > 1 || marks > 0 || scrub;
    const length = input.seconds * count + (ending?.seconds ?? 0);
    const plan = await this.planSound(input.sound, length);
    const { clip: clipHoldMicroUsd, join: joinHoldMicroUsd } = clipHoldsOf(facts, { clips: count, last: input.clips.some((clip) => clip.last), marks, joined, resolution, seconds: input.seconds });
    const holdMicroUsd = clipHoldMicroUsd * count + joinHoldMicroUsd + plan.holdMicroUsd;
    await assertWorkspaceInUse(this.prisma, input.workspaceId);
    const hold = await this.credits.hold(input.accountId, creditsFor(holdMicroUsd, creditMicroUsd), input.action);

    return {
      provider: provider.name,
      model: row.model,
      run: async (signal) => {
        const call = this.caller(input);
        // The clips, a few at a time, each started in its turn. After one fails no other is started: those under way finish, and are paid for.
        const clips: Array<VideoCall | undefined> = input.clips.map(() => undefined);
        let next = 0;
        let stopped = false;
        const worker = async (): Promise<void> => {
          while (!stopped && next < count) {
            const index = next;
            next += 1;
            const clip = input.clips[index]!;
            const done = await call("clip", clipHoldMicroUsd, () => provider.generateVideo({ model: row.model, profile: facts.profile, prompt: clip.prompt, input: clip.input, ...(clip.last ? { last: clip.last } : {}), seconds: input.seconds, resolution, signal }));
            // A clip that cannot be joined is no use to a video of several.
            clips[index] = done.made && joined && !done.made.ref ? { ...done, made: null, errorCode: ProviderErrorCode.badResponse } : done;
            if (!clips[index].made) stopped = true;
          }
        };
        await Promise.all(Array.from({ length: Math.min(CLIPS_AT_ONCE, count) }, worker));

        const tried = clips.filter((item): item is VideoCall => item !== undefined);
        const allMade = tried.length === count && tried.every((item) => item.made);
        const join =
          allMade && joined
            ? await call("join", joinHoldMicroUsd, () =>
                provider.joinVideos({ refs: tried.map((item) => item.made!.ref!), width: input.width, height: input.height, ...(scrub ? { scrub } : {}), ...(overlay ? { overlay: { bytes: overlay, mimeType: "image/png" as const } } : {}), ...(ending ? { ending: { picture: { bytes: ending.picture, mimeType: "image/png" as const }, seconds: ending.seconds } } : {}), signal }),
              )
            : null;
        const picture = join ? [...tried, join] : tried;
        // The video without sound: the join (with what was put on it), or its only clip. Null when a clip or the join failed.
        const silent = allMade ? (join ? join.made : tried[0]!.made) : null;
        const sounded = silent ? await this.addSound(provider, plan, { ref: silent.ref, bytes: silent.file.bytes }, length, call, signal) : null;
        const calls = [...picture, ...(sounded?.calls ?? [])];
        const video = sounded?.mixed ?? silent;
        // The call the video ended with: the first clip or join that failed, else the call its file came from.
        const last = picture.find((item) => !item.made) ?? (sounded?.mixed ? sounded.calls.at(-1)! : picture.at(-1)!);
        let errorCode = last.made ? undefined : last.errorCode;
        const costMicroUsd = calls.reduce((sum, item) => sum + costOf(item), 0);

        let file: WorkspaceFileDto | null = null;
        let kept: WorkspaceFileDto | null = null;
        if (video && silent) {
          const stored = { workspaceId: input.workspaceId, userId: input.userId, name: input.name, type: VIDEO_MIME.mimeType, poster: input.poster, width: input.width, height: input.height, durationMs: length * 1000 };
          try {
            file = await this.files.storeMade({ ...stored, working: input.working, bytes: video.file.bytes, sound: sounded?.mixed != null });
          } catch (err) {
            errorCode = STORE_FAILED;
            this.logger.error({ event: AiEvent.mediaNotStored, accountId: input.accountId, workspaceId: input.workspaceId, action: input.action, taskId: video.taskId, costMicroUsd, errorCode: err instanceof AppException ? err.errorCode : "unknown", ...(err instanceof AppException ? {} : { err }) }, "A made file was not kept");
          }
          // The video without its sound is kept as a working file, so its sound can be made again without its clips. A silent video is its own.
          kept = file && sounded?.mixed ? await this.files.storeMade({ ...stored, working: true, bytes: silent.file.bytes }).catch(() => null) : file;
        }
        return this.conclude(input, { hold, holdMicroUsd, creditMicroUsd, provider: provider.name, model: row.model, calls, last, file, charged: Boolean(file) || !video, errorCode, silent: kept, sound: sounded?.sound ?? plan.sound, facts: { clips: count, seconds: input.seconds, overlay: overlay ? 1 : 0, endingSeconds: ending?.seconds ?? 0 } });
      },
    };
  }

  /**
   * Starts a video's sound alone (docs/features/videos.md, Sound): the music, the voice and their
   * mix, put on a video that was made before, whose clips are not made again. Refused for the same
   * reasons as a video. Held and charged: the sound and the mix only. With nothing to make (no
   * sound asked for, or no model chosen for what was), `run` keeps the video as it is, as a new
   * file, and charges nothing. When sound was to be made and none could be, it ends as failed and
   * no file is kept.
   */
  async startSound(input: VideoSoundAction): Promise<MediaRun> {
    if (!(await this.flags.isEnabled(FLAG.video))) throw closed("video");
    const ready = await this.ready("video");
    if (!ready.ok) throw aiUnavailable(ready.why);
    const gateClosed = await this.gate.closed();
    if (gateClosed) throw aiUnavailable(GATE_CLOSED[gateClosed]);
    const { provider, row, creditMicroUsd } = ready;
    if (!Number.isFinite(input.seconds) || input.seconds <= 0) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The model cannot make this request", [{ field: "seconds", rule: "isPositive" }]);
    const plan = await this.planSound(input.sound, input.seconds);
    const stored = { workspaceId: input.workspaceId, userId: input.userId, name: input.name, working: input.working, type: VIDEO_MIME.mimeType, poster: input.poster, width: input.width, height: input.height, durationMs: Math.round(input.seconds * 1000) };
    const base = { provider: provider.name, model: row.model };

    if (!plan.music && !plan.voice) {
      return {
        ...base,
        run: async () => {
          // Nothing is asked of the provider: the video as it is, with no sound.
          const file = await this.files.storeMade({ ...stored, bytes: input.video }).catch(() => null);
          const outcome: MediaOutcome = { status: file ? "complete" : "failed", file, credits: 0, costMicroUsd: 0, ...base, errorCode: file ? undefined : STORE_FAILED, silent: null, sound: plan.sound };
          this.logger.info({ event: file ? AiEvent.mediaMade : AiEvent.mediaFailed, accountId: input.accountId, workspaceId: input.workspaceId, action: input.action, kind: input.kind, status: outcome.status, calls: 0, fileId: file?.id ?? null, credits: 0, costMicroUsd: 0, ...base, music: plan.sound.music, voice: plan.sound.voice, errorCode: outcome.errorCode }, "Media action ended");
          return outcome;
        },
      };
    }

    const holdMicroUsd = plan.holdMicroUsd;
    await assertWorkspaceInUse(this.prisma, input.workspaceId);
    const hold = await this.credits.hold(input.accountId, creditsFor(holdMicroUsd, creditMicroUsd), input.action);
    return {
      ...base,
      run: async (signal) => {
        const sounded = await this.addSound(provider, plan, { ref: null, bytes: input.video }, input.seconds, this.caller(input), signal);
        const { calls, mixed } = sounded;
        // The call it ended with: the mix that made the file, else the first call that failed.
        const last = mixed ? calls.at(-1)! : calls.find((item) => !item.made)!;
        let errorCode = mixed ? undefined : last.errorCode;
        let file: WorkspaceFileDto | null = null;
        if (mixed) {
          try {
            file = await this.files.storeMade({ ...stored, bytes: mixed.file.bytes, sound: true });
          } catch (err) {
            errorCode = STORE_FAILED;
            this.logger.error({ event: AiEvent.mediaNotStored, accountId: input.accountId, workspaceId: input.workspaceId, action: input.action, taskId: mixed.taskId, errorCode: err instanceof AppException ? err.errorCode : "unknown", ...(err instanceof AppException ? {} : { err }) }, "A made file was not kept");
          }
        }
        return this.conclude(input, { hold, holdMicroUsd, creditMicroUsd, ...base, calls, last, file, charged: Boolean(file) || !mixed, errorCode, silent: null, sound: sounded.sound, facts: { seconds: input.seconds } });
      },
    };
  }

  /** What a video's sound can be made with now (docs/features/videos.md, Sound): whether a music model is chosen, and the speech model's voices. Empty when videos are off. */
  async soundOptions(): Promise<{ music: boolean; voices: MediaVoice[]; textMax: number | null }> {
    if (!(await this.flags.isEnabled(FLAG.video)) || !this.provider) return { music: false, voices: [], textMax: null };
    const [music, speech] = [await this.models.factsFor("music"), await this.models.factsFor("speech")];
    return { music: music !== null, voices: speech?.voices ?? [], textMax: speech?.textMax ?? null };
  }

  /**
   * What of a video's sound is made, with which models, and what is held for it. Music and a voice
   * are made only by a model staff chose: with none, that part is `unavailable`, never a failure.
   * A voice speaks in the one asked for when the model has it for the language, else in the
   * model's first for the language; with none, or a text longer than the model takes, it is
   * `unavailable`.
   */
  private async planSound(ask: VideoSoundAsk | undefined, seconds: number): Promise<SoundPlan> {
    const wanted = ask?.voice ?? null;
    const musicFacts = ask?.music != null ? await this.models.factsFor("music") : null;
    const speechFacts = wanted ? await this.models.factsFor("speech") : null;
    const offered = (speechFacts?.voices ?? []).filter((voice) => wanted !== null && voice.languages.includes(wanted.language));
    const speaker = offered.find((voice) => voice.key === wanted?.voice) ?? offered[0];
    const speakable = wanted !== null && speechFacts !== null && speaker !== undefined && (speechFacts.textMax === null || wanted.text.length <= speechFacts.textMax);
    const music = ask?.music != null && musicFacts ? { facts: musicFacts, prompt: ask.music, holdMicroUsd: musicHoldOf(musicFacts.prices, seconds) } : null;
    const voice = speakable ? { facts: speechFacts, text: wanted.text, language: wanted.language, voice: speaker.key, holdMicroUsd: speechHoldOf(speechFacts.prices, wanted.text) } : null;
    const mixHoldMicroUsd = music || voice ? VIDEO_MIX_HOLD_MICRO_USD : 0;
    return {
      music,
      voice,
      mixHoldMicroUsd,
      holdMicroUsd: (music?.holdMicroUsd ?? 0) + (voice?.holdMicroUsd ?? 0) + mixHoldMicroUsd,
      sound: { music: ask?.music == null ? "off" : music ? "on" : "unavailable", voice: wanted === null ? "off" : voice ? "on" : "unavailable", voiceKey: voice?.voice ?? null },
    };
  }

  /**
   * Makes a video's sound and puts it on: the music and the voice at the same time, then one mix.
   * A part that fails is left out and the other still goes on; when the mix itself fails, or no
   * part was made, there is no mixed video and every part asked for is `failed`.
   */
  private async addSound(provider: NonNullable<MediaSlot>, plan: SoundPlan, video: { ref: string | null; bytes: Buffer }, seconds: number, call: Caller, signal: AbortSignal | undefined): Promise<{ calls: VideoCall[]; mixed: MediaResult | null; sound: MediaSoundOutcome }> {
    const { music, voice } = plan;
    if (!music && !voice) return { calls: [], mixed: null, sound: plan.sound };
    const [bed, spoken] = await Promise.all([
      music ? call("music", music.holdMicroUsd, () => provider.generateMusic({ model: music.facts.model, profile: music.facts.profile, prompt: music.prompt, seconds, signal }), music.facts.model) : null,
      voice ? call("voice", voice.holdMicroUsd, () => provider.generateSpeech({ model: voice.facts.model, profile: voice.facts.profile, text: voice.text, language: voice.language, voice: voice.voice, signal }), voice.facts.model) : null,
    ]);
    const refs = { music: bed?.made?.ref ?? null, voice: spoken?.made?.ref ?? null };
    const mix = refs.music !== null || refs.voice !== null ? await call("mix", plan.mixHoldMicroUsd, () => provider.mixVideo({ video: video.ref !== null ? { ref: video.ref } : { bytes: video.bytes }, music: refs.music, voice: refs.voice, seconds, signal })) : null;
    const mixed = mix?.made ?? null;
    const state = (planned: boolean, ref: string | null, before: MediaSoundState): MediaSoundState => (!planned ? before : mixed && ref !== null ? "on" : "failed");
    return {
      calls: [bed, spoken, mix].filter((item): item is VideoCall => item !== null),
      mixed,
      sound: { music: state(music !== null, refs.music, plan.sound.music), voice: state(voice !== null, refs.voice, plan.sound.voice), voiceKey: mixed && refs.voice !== null ? plan.sound.voiceKey : null },
    };
  }

  /** Makes one call of a video, and answers how it went instead of throwing. */
  private caller(input: Pick<MediaActionBase, "accountId" | "action">): Caller {
    return async (step, holdShare, make, model) => {
      try {
        return { step, model, made: await make(), holdMicroUsd: holdShare };
      } catch (error) {
        if (!(error instanceof ProviderError)) this.logger.error({ event: AiEvent.mediaFailed, accountId: input.accountId, action: input.action, err: error }, "Media action failed");
        return { step, model, made: null, holdMicroUsd: holdShare, errorCode: error instanceof ProviderError ? error.errorCode : "ai_error", vendorCode: error instanceof ProviderError ? error.vendorCode : undefined };
      }
    };
  }

  /**
   * Ends a video, or a video's sound: settles the hold for what its calls cost, writes one row per
   * call and tells staff what they need to hear. The person pays for a file they got, and for the
   * calls made of one that a call failed (`charged`); one made whole and then not kept is
   * Orvistra's cost.
   */
  private async conclude(
    input: MediaActionBase & { kind: MediaKind },
    end: { hold: CreditHold; holdMicroUsd: number; creditMicroUsd: number; provider: string; model: string; calls: VideoCall[]; last: VideoCall; file: WorkspaceFileDto | null; charged: boolean; errorCode: string | undefined; silent: WorkspaceFileDto | null; sound: MediaSoundOutcome; facts: Record<string, number> },
  ): Promise<MediaOutcome> {
    const { hold, calls, last, file, errorCode } = end;
    const costMicroUsd = calls.reduce((sum, item) => sum + costOf(item), 0);
    const status = file ? ("complete" as const) : ("failed" as const);
    const asked = end.charged && costMicroUsd > 0 ? creditsFor(costMicroUsd, end.creditMicroUsd) : 0;
    const sourceOf = (item: VideoCall) => (!item.made ? "none" : item.made.costMicroUsd === null ? "rates" : "provider");
    const made = calls.filter((item) => item.made);
    const costSource = !made.length ? "none" : made.some((item) => item.made!.costMicroUsd === null) ? "rates" : "provider";
    const taken = await this.credits.settle(hold, { credits: asked, detail: { status, costMicroUsd, costSource, provider: end.provider, model: end.model, taskId: last.made?.taskId ?? null, fileId: file?.id ?? null, calls: calls.length } });
    const credits = hold.unlimited ? asked : taken;
    const outcome: MediaOutcome = { status, file, credits, costMicroUsd, provider: end.provider, model: end.model, errorCode, silent: end.silent, sound: end.sound };

    // One row per call. The video's credits, and the credits held for it, are on the row of the call it ended with.
    for (const item of calls) {
      const ended = item === last;
      await this.record(input, { provider: end.provider, model: item.model ?? end.model }, {
        taskId: item.made?.taskId ?? null,
        status: ended ? status : item.made ? "complete" : "failed",
        errorCode: ended ? (errorCode ?? null) : (item.errorCode ?? null),
        holdMicroUsd: item.holdMicroUsd,
        holdCredits: ended ? hold.amount : 0,
        costMicroUsd: costOf(item),
        costSource: sourceOf(item),
        credits: ended ? credits : 0,
        step: ended ? null : item.step,
      });
    }
    await this.gate.spent(costMicroUsd);
    await this.afterwards(outcome, end.holdMicroUsd, last.vendorCode);
    // A part of the sound that could not be made did not fail the video: staff still hear of a fault.
    const lost = calls.find((item) => !item.made && item !== last);
    if (lost && !outcome.errorCode) await this.afterwards({ ...outcome, errorCode: lost.errorCode }, end.holdMicroUsd, lost.vendorCode);
    this.logger.info(
      { event: file ? AiEvent.mediaMade : AiEvent.mediaFailed, accountId: input.accountId, workspaceId: input.workspaceId, action: input.action, kind: input.kind, status, ...end.facts, calls: calls.length, music: end.sound.music, voice: end.sound.voice, fileId: file?.id ?? null, sizeBytes: file?.sizeBytes ?? null, credits, costMicroUsd, costSource, provider: end.provider, model: end.model, errorCode },
      "Media action ended",
    );
    return outcome;
  }

  /** Whether a person may speak a message now: a model that writes recordings down is chosen, and can be used. */
  async hears(): Promise<boolean> {
    return (await this.models.factsFor("transcript")) !== null;
  }

  /**
   * A person's recording written down (docs/features/ai-and-chat.md, Speaking). Held for the longest
   * it may last, charged what it really cost; nothing when it fails. The recording is kept nowhere.
   */
  async transcribe(input: MediaActionBase & { audio: { bytes: Buffer; mimeType: string }; secondsMax: number }): Promise<{ text: string; credits: number }> {
    const ready = await this.ready("transcript");
    if (!ready.ok) throw aiUnavailable(ready.why);
    const gateClosed = await this.gate.closed();
    if (gateClosed) throw aiUnavailable(GATE_CLOSED[gateClosed]);
    const { provider, row, creditMicroUsd } = ready;
    const holdMicroUsd = transcriptHoldOf(factsOf(row).prices, input.secondsMax);
    await assertWorkspaceInUse(this.prisma, input.workspaceId);
    const hold = await this.credits.hold(input.accountId, creditsFor(holdMicroUsd, creditMicroUsd), input.action);

    let heard: TranscriptResult | null = null;
    let errorCode: string | undefined;
    let vendorCode: string | undefined;
    try {
      heard = await provider.transcribe({ model: row.model, profile: factsOf(row).profile, audio: input.audio });
    } catch (error) {
      errorCode = error instanceof ProviderError ? error.errorCode : "ai_error";
      vendorCode = error instanceof ProviderError ? error.vendorCode : undefined;
      if (!(error instanceof ProviderError)) this.logger.error({ event: AiEvent.mediaFailed, accountId: input.accountId, action: input.action, err: error }, "A recording was not written down");
    }
    const status = heard ? ("complete" as const) : ("failed" as const);
    const costMicroUsd = heard ? (heard.costMicroUsd ?? holdMicroUsd) : 0;
    const costSource = !heard ? "none" : heard.costMicroUsd === null ? "rates" : "provider";
    const asked = costMicroUsd > 0 ? creditsFor(costMicroUsd, creditMicroUsd) : 0;
    const taken = await this.credits.settle(hold, { credits: asked, detail: { status, costMicroUsd, costSource, provider: provider.name, model: row.model, taskId: heard?.taskId ?? null } });
    const credits = hold.unlimited ? asked : taken;
    const outcome: MediaOutcome = { status, file: null, credits, costMicroUsd, provider: provider.name, model: row.model, errorCode };
    await this.record({ ...input, kind: "transcript" }, outcome, { taskId: heard?.taskId ?? null, status, errorCode: errorCode ?? null, holdMicroUsd, holdCredits: hold.amount, costMicroUsd, costSource, credits, step: null });
    await this.gate.spent(costMicroUsd);
    await this.afterwards(outcome, holdMicroUsd, vendorCode);
    this.logger.info({ event: heard ? AiEvent.transcribed : AiEvent.mediaFailed, accountId: input.accountId, workspaceId: input.workspaceId, action: input.action, kind: "transcript", status, sizeBytes: input.audio.bytes.length, credits, costMicroUsd, costSource, provider: provider.name, model: row.model, errorCode }, "Media action ended");
    if (!heard) throw aiUnavailable("The recording could not be written down");
    return { text: heard.text, credits };
  }

  /** One row per call, with numbers only. Never throws: the action already ran and is settled. */
  private async record(input: MediaActionBase & { kind: MediaKind }, outcome: Pick<MediaOutcome, "provider" | "model">, call: CallRecord): Promise<void> {
    try {
      await this.prisma.aiCall.create({
        data: {
          taskId: call.taskId,
          action: input.action,
          role: input.role ?? null,
          kind: input.kind,
          accountId: input.accountId,
          workspaceId: input.workspaceId,
          provider: outcome.provider,
          model: outcome.model,
          status: call.status,
          finish: null,
          step: call.step,
          errorCode: call.errorCode,
          holdMicroUsd: call.holdMicroUsd,
          holdCredits: call.holdCredits,
          costMicroUsd: call.costMicroUsd,
          costSource: call.costSource,
          credits: call.credits,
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
