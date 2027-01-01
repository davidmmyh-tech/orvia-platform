import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { AiRunner, MediaRunner } from "@/modules/core/ai/ai.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import { Files } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { DESIGN_FORMATS } from "./design-rules";
import { makerOf, ROLES } from "./roles";
import { taskSystemTurn } from "./task-rules";
import type { TaskWorkDto } from "./task-work.dto";
import { Tasks } from "./tasks";
import { TaskEvent } from "./team.events";
import { photoLimits } from "./product-rules";
import type { Prisma } from "@/generated/prisma/client";
import { filesOfStoryboard, readStoryboard, storyboardOfTask, storyboardProblem } from "./task-brief-rules";
import { clipSeconds, FILM_SHAPES, FILM_STILLS, filmOf, VIDEO_MAKE, VIDEO_PICTURES_MAX, VIDEO_SCENES_DEFAULT, VIDEO_SCENES_MAX, VIDEO_SHAPE_DEFAULT, VIDEO_SHAPE_IDS, VIDEO_SHAPES } from "./video-rules";
import { isVoiceLanguage, MUSIC_MOOD_MAX, readSound, soundProblem, VOICE_CHARS_PER_SECOND, VOICE_LANGUAGES, VOICE_SCRIPT_MAX, type VoiceLanguage } from "./video-sound-rules";
import type { VideoOptionsDto } from "./video-work.dto";
import { contentLanguage, type VideoOn, videoSeconds } from "./put-on-rules";

/** A video's sound as it is sent (video-sound-rules.ts `VideoSound`, before it is read). */
export interface VideoSoundSent {
  music?: { on?: boolean | null; mood?: string | null } | null;
  voice?: { on?: boolean | null; script?: string | null; language?: string | null; voice?: string | null } | null;
}

/** A video as it is asked for: its storyboard, as a person filled it in the studio or the Team chat decided it (task-brief-rules.ts `Storyboard`, before it is read). */
export interface VideoAsk {
  shape?: string | null;
  loop?: boolean | null;
  /** A film a page's scroll plays (`Storyboard.scroll`). */
  scroll?: boolean | null;
  note?: string | null;
  scenes: ReadonlyArray<{ kind: string; fileId?: string | null; picture?: number | null; photos?: readonly string[] | null; line?: string | null; example?: string | null; shot?: string | null }>;
  sound?: VideoSoundSent | null;
  /** What is put on it (put-on-rules.ts `VideoOn`, before it is read). Left out: the logo, and no end card. */
  on?: { logo?: boolean | null; end?: { on?: boolean | null; items?: readonly string[] | null; text?: string | null; productId?: string | null; discountId?: string | null; language?: string | null } | null } | null;
}

/**
 * Asking the Videographer for a video (docs/features/videos.md): a storyboard of scenes, each
 * one clip, either a picture of the workspace brought to life or a product scene, drawn from
 * photos of the product and then moving, mixed freely. The ask becomes a task of no campaign that the worker
 * runs like any other (TaskRunner), and its result is reviewed like any draft. Asked from the
 * video studio, from the store's editors and by the Team chat's hand-off, which all send the same
 * ask. A person asking directly makes the choices themselves, and what they leave empty (a scene's
 * line) the role fills. The note and the lines are never logged.
 */
@Injectable()
export class VideoWork {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: Tasks,
    private readonly files: Files,
    private readonly media: MediaRunner,
    private readonly runner: AiRunner,
    private readonly briefs: Briefs,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VideoWork.name);
  }

  /** The language a voiceover starts in for a workspace: its content's language, Arabic unless that is English only. */
  private async languageOf(workspaceId: string): Promise<VoiceLanguage> {
    const brief = await this.briefs.get(workspaceId).catch(() => null);
    return contentLanguage(brief?.audience?.language);
  }

  /** What a video can be asked with now: what the page offers. */
  async options(workspaceId: string): Promise<VideoOptionsDto> {
    // Null while the switch is off, no video model is set and priced, or the AI gate is closed.
    const [limits, image, sound, languageDefault] = await Promise.all([this.media.limits("video"), this.media.limits("image"), this.media.soundOptions(), this.languageOf(workspaceId)]);
    const seconds = clipSeconds(limits?.seconds ?? null);
    const languages = VOICE_LANGUAGES.filter((language) => sound.voices.some((voice) => voice.languages.includes(language)));
    return {
      available: limits !== null,
      picturesMax: VIDEO_PICTURES_MAX,
      secondsPerPicture: seconds,
      shapes: [VIDEO_SHAPE_DEFAULT, ...VIDEO_SHAPE_IDS.filter((id) => id !== VIDEO_SHAPE_DEFAULT)].map((id) => ({ id, width: VIDEO_SHAPES[id][0], height: VIDEO_SHAPES[id][1] })),
      // A scene's still is drawn from the product's photo: an image model that takes no picture cannot make one.
      product: { available: limits !== null && (image?.maxInputs ?? 0) > 0, ...photoLimits(image?.maxInputs ?? 0), scenesDefault: VIDEO_SCENES_DEFAULT, scenesMax: VIDEO_SCENES_MAX, secondsPerScene: seconds },
      sound: {
        music: { available: sound.music, moodMax: MUSIC_MOOD_MAX },
        voice: {
          available: languages.length > 0,
          languages,
          // A language no voice speaks is never the one a form starts in.
          languageDefault: languages.length > 0 && !languages.includes(languageDefault) ? languages[0]! : languageDefault,
          voices: sound.voices.map((voice) => ({ key: voice.key, name: voice.name, languages: voice.languages.filter(isVoiceLanguage) })),
          charsPerSecond: VOICE_CHARS_PER_SECOND,
          scriptMax: VOICE_SCRIPT_MAX,
        },
      },
    };
  }

  /**
   * The most a film a page's scroll plays may take, in credits (docs/features/sites/fill.md, "Cost"):
   * the writing, a still for each moment and the clips between them, counted as the task runner
   * makes them. Null: none can be made now.
   */
  async filmCredits(workspaceId: string, film: { shape: (typeof VIDEO_SHAPE_IDS)[number]; moments: number; photos: number }): Promise<number | null> {
    const [video, image, brief] = await Promise.all([this.media.limits("video"), this.media.limits("image"), this.briefs.compiled(workspaceId)]);
    if (!video || !image) return null;
    const { moments, clips } = filmOf(film.moments, video.lastFrame && image.maxInputs >= 2);
    const role = makerOf(VIDEO_MAKE);
    const still = async (index: number): Promise<number | null> => {
      // A later moment is drawn from the photos and the first moment's still.
      const inputs = Math.min(image.maxInputs, film.photos + (index > 0 ? 1 : 0));
      const at = ([width, height]: readonly [number, number]) => this.media.quote({ kind: "image", width, height, inputs, use: "video_still" });
      return (await at(FILM_STILLS[film.shape])) ?? (await at(DESIGN_FORMATS[film.shape]));
    };
    const [width, height] = FILM_SHAPES[film.shape];
    const parts = await Promise.all([
      this.runner.quote({ workspaceId, role, turns: [taskSystemTurn(role, brief, VIDEO_MAKE)], maxOutputTokens: ROLES[role].maxOutputTokens }),
      ...Array.from({ length: moments }, (_, index) => still(index)),
      this.media.quote({ kind: "video", width, height, clips, seconds: clipSeconds(video.seconds), last: moments > 1, scrub: true }),
    ]);
    return parts.reduce<number | null>((sum, part) => (sum === null || part === null ? null : sum + part), 0);
  }

  /** Refuses the sound a person sent when it cannot be made as they sent it (`soundProblem`). `scenes`: how many clips the video has; `on`: what is put on it, whose end card the sound runs under. */
  private async assertSound(sound: Parameters<typeof soundProblem>[0], scenes: number, on: Pick<VideoOn, "end">): Promise<void> {
    if (!sound.voice.on) return;
    const [limits, offered] = await Promise.all([this.media.limits("video"), this.media.soundOptions()]);
    const problem = soundProblem(sound, videoSeconds(scenes, clipSeconds(limits?.seconds ?? null), on), offered);
    if (problem) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [problem]);
  }

  /**
   * Queues the video. Refused before anything is queued with `ai_video_closed` while the switch
   * is off (and for a storyboard with a product scene `ai_media_closed` while pictures are, since
   * its stills are pictures), and `validation_failed` for a storyboard with no scene or too many
   * of a kind (`scenes`), a picture scene that names no picture or a product scene with no photo
   * of the product (`scenes.{n}.fileId`, `scenes.{n}.photos`: a video is never made from words
   * alone, and a product's look is never made up), a file that is not a picture of this
   * workspace (`scenes`, `exists`), and a voiceover that cannot be spoken as sent (`sound.voice.…`:
   * no voice is offered, the language or the voice is not, or the person's script is longer than
   * the video holds). Credits are held when it runs, not here.
   */
  async ask(workspaceId: string, userId: string, input: VideoAsk): Promise<TaskWorkDto> {
    if (!(await this.flags.isEnabled("ai_video"))) throw new AppException(ErrorCode.ai_video_closed, HttpStatus.FORBIDDEN, "Videos are off (flag ai_video)");
    const product = input.scenes.some((scene) => scene.kind === "product");
    if (product && !(await this.flags.isEnabled("ai_media"))) throw new AppException(ErrorCode.ai_media_closed, HttpStatus.FORBIDDEN, "Designs and 3D models are off (flag ai_media)");
    const problem = storyboardProblem(input);
    if (problem) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [problem]);
    // Read by the one reader: what is stored is what it built.
    const board = readStoryboard(input, { files: null, language: await this.languageOf(workspaceId) });
    if (!board) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [{ field: "scenes", rule: "isNotEmpty" }]);
    await this.assertSound(board.sound, board.scenes.length, board.on);
    const fileIds = filesOfStoryboard(board);
    if ((await this.files.picturesAmong(workspaceId, fileIds)).size !== fileIds.length) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Not a picture of this workspace", [{ field: "scenes", rule: "exists" }]);
    const now = this.clock.now();
    const role = makerOf(VIDEO_MAKE);
    const { note, ...decided } = board;
    const task = await this.prisma.campaignTask.create({
      data: { workspaceId, role, make: VIDEO_MAKE, format: board.shape, brief: { video: { ...decided, note: "" } } as unknown as Prisma.InputJsonObject, sourceFileIds: fileIds, askedById: userId, what: note, productIds: [], position: 0, status: "queued", createdAt: now, updatedAt: now },
      select: { id: true },
    });
    this.logger.info({ event: TaskEvent.asked, workspaceId, taskId: task.id, role, make: VIDEO_MAKE, scenes: board.scenes.length, productScenes: board.scenes.filter((scene) => scene.kind === "product").length, loop: board.loop, scroll: board.scroll === true, shape: board.shape, music: board.sound.music.on, voice: board.sound.voice.on, ownScript: board.sound.voice.script !== null, logo: board.on.logo, endCard: board.on.end.on ? board.on.end.items : [], userId }, "A video asked for");
    await this.tasks.wake(workspaceId);
    return this.tasks.work(workspaceId, task.id);
  }

  /**
   * A person changes the sound of a video in review (docs/features/videos.md, Sound): the music,
   * the voice and their mix are made again on the video as it is, and its clips are not. Only the
   * sound is charged. The new sound replaces the storyboard's. Refused with `not_found` for a task
   * that is no video of this workspace, `task_not_in_review`, `video_sound_unchangeable` when the
   * video without its sound is no longer kept (it is a working file, deleted with the temporary
   * files: changes then make the whole video again, through `task_askChanges`), `ai_video_closed`
   * while videos are off, and `validation_failed` as an ask's sound is. The script is never logged.
   */
  async changeSound(workspaceId: string, taskId: string, userId: string, sent: VideoSoundSent): Promise<TaskWorkDto> {
    if (!(await this.flags.isEnabled("ai_video"))) throw new AppException(ErrorCode.ai_video_closed, HttpStatus.FORBIDDEN, "Videos are off (flag ai_video)");
    const task = await this.prisma.campaignTask.findFirst({ where: { id: taskId, workspaceId, make: VIDEO_MAKE }, select: { id: true, campaignId: true, role: true, status: true, brief: true, format: true, scenes: true, sceneFileId: true, sourceFileIds: true, waitsForId: true, what: true, silentFileId: true } });
    if (!task) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Task not found");
    if (task.status !== "in_review") throw new AppException(ErrorCode.task_not_in_review, HttpStatus.CONFLICT, "Only a task whose draft is in review is approved or sent back");
    const kept = task.silentFileId ? await this.files.videoFacts(workspaceId, [task.silentFileId]) : null;
    const silent = task.silentFileId ? kept?.get(task.silentFileId) : undefined;
    const board = storyboardOfTask(task, true);
    // A film a scroll plays has no sound to change.
    if (!silent || !board || board.scroll) throw new AppException(ErrorCode.video_sound_unchangeable, HttpStatus.CONFLICT, "The video without its sound is no longer kept");
    const sound = readSound(sent, { loop: board.loop, language: await this.languageOf(workspaceId) });
    if (sound.voice.on) {
      const problem = soundProblem(sound, Math.round(silent.durationMs / 1000), await this.media.soundOptions());
      if (problem) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Invalid request", [problem]);
    }
    const { count } = await this.prisma.campaignTask.updateMany({
      where: { id: taskId, workspaceId, status: "in_review" },
      data: { status: "changes_requested", changeSound: true, changeNote: null, changePicture: null, brief: { video: { ...board, note: "", sound } } as unknown as Prisma.InputJsonObject, updatedAt: this.clock.now() },
    });
    if (count === 0) throw new AppException(ErrorCode.task_not_in_review, HttpStatus.CONFLICT, "Only a task whose draft is in review is approved or sent back");
    this.logger.info({ event: TaskEvent.changesAsked, workspaceId, campaignId: task.campaignId, taskId, role: task.role, userId, soundOnly: true, music: sound.music.on, voice: sound.voice.on, ownScript: sound.voice.script !== null }, "A video's sound asked for again");
    await this.tasks.wake(workspaceId);
    return this.tasks.work(workspaceId, taskId);
  }
}
