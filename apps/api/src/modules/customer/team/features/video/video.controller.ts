import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AskVideoDto, ChangeVideoSoundDto, TaskWorkDto, Team, VideoOptionsDto, VideoWork } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * Asking the Videographer for a video (docs/features/videos.md): a storyboard of scenes, each a
 * picture of the workspace brought to life or a product scene drawn from photos of the product;
 * asked by a person from the video studio or from a store's editor. A campaign's plan gives the
 * same work as a task, with no call here. Anyone who can open the workspace.
 */
@ApiTags("team")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: a workspace the caller cannot open." })
@Controller("workspaces/:workspaceId/team/video-work")
export class VideoController {
  constructor(
    private readonly team: Team,
    private readonly work: VideoWork,
  ) {}

  @Get("options")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "videoWork_options",
    summary: "What a video can be asked with now",
    description:
      "Whether a video can be made now (staff switch it with the flag `ai_video` and choose the model), the most picture scenes one takes, how long each clip is with the model in use, and the shapes; under `product`, what a product scene can be asked with: how many photos of the product the image model takes, how many product scenes, how long each; and under `sound`, what its sound can be asked with: whether music can be made (staff choose the music model; with none a video is made without music), and the voices a voiceover can be spoken in with the speech model staff chose (none: no voiceover is offered), the language one starts in for this workspace and how long a script may be. The page offers no more than this.",
  })
  @ApiDataResponse(VideoOptionsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
  async options(@CurrentMember() caller: Membership): Promise<VideoOptionsDto> {
    await this.team.assertOpen();
    return this.work.options(caller.workspaceId!);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "videoWork_ask",
    summary: "Ask the Videographer for a video: a storyboard of scenes",
    description:
      "Queues a task of no campaign for the Videographer (`role` `video`, `make` `video`); the worker makes it, and it is read and reviewed like any task (`task_get`, `roleOutputs_list`, `task_approve`, `task_askChanges`, `task_discard`). The body is the storyboard: its `scenes` in order, each one clip, joined into one video, with its sound (`sound`: light instrumental music, on unless said otherwise, and a voiceover when asked for, its script the person's own or written by the Videographer) put on after. A scene of kind `picture` is one picture of the workspace's files (`fileId`) brought to life; a scene of kind `product` is a realistic still of one product, drawn from the photos of it (`photos`, the product exactly as they show it) in the setting its `line` says (and `example` as a scene to follow), which is then the first frame of its clip. The two kinds may be mixed in one video. A person asking directly makes the choices here; a scene's `line` left empty is the Videographer's to fill. The draft's `fileId` is the video, a workspace file of kind `generated_video`, and its `text` what was written for each scene (`### Clip n` lines for a video of pictures alone; otherwise `### Scene n` with a `Movement:` and, for a product scene, its `Still:`). Approving keeps the file. Credits are held when it is made, not here: with none left the task waits (`error`), and a still or a clip that fails ends the task as failed, with what was already made still charged. A picture that shows a person's face is never animated: the task then fails as `picture_has_face`, naming the pictures in `faceFileIds`, before any clip is made. Photos that do not show the product well end the task as `photo_mismatch`, with only the text charged. `loop` is kept with the task and told to the Videographer (the video ends where it began); no model is asked for a seamless loop.",
  })
  @ApiDataResponse(TaskWorkDto, { status: HttpStatus.CREATED })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`ai_video_closed\`: videos are off (flag \`ai_video\`). \`ai_media_closed\`: a storyboard with a product scene while pictures are off (flag \`ai_media\`). ${refusals}` })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: no scene (`scenes`, `isNotEmpty` or `arrayMinSize`: a video is never made from words alone), more than six picture scenes or three product scenes (`scenes`, `arrayMaxSize`), a picture scene with no picture (`scenes.{n}.fileId`, `isNotEmpty`), a product scene with no photo of the product (`scenes.{n}.photos`, `isNotEmpty`), a file that is not a picture of this workspace (`scenes`, `exists`), a note over 300 characters or a line over 200 (`maxLength`), a shape that is none of the three (`shape`, `isIn`); and for its sound: a voiceover while none is offered (`sound.voice.on`, `unavailable`), a language no voice speaks or a voice not offered for it (`sound.voice.language`, `sound.voice.voice`, `isIn`), a script of the person's longer than the video holds (`sound.voice.script`, `maxLength`: 13 characters for each second)." })
  async ask(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: AskVideoDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.work.ask(caller.workspaceId!, user.id, body);
  }

  @Post(":taskId/sound")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "videoWork_changeSound",
    summary: "Change the sound of a video in review, without making the video again",
    description:
      "For a video whose draft is in review and whose work says `soundChangeable`: its music, its voice and their mix are made again on the video as it is. The clips are not made again, and only the sound is charged (the draft's `credits`). The body is the sound the video is to have, which replaces the storyboard's: music on or off and its mood, a voiceover on or off with the person's script or none (the Videographer then writes it, or the script of the draft before is spoken again), its language and voice. The task goes to `changes_requested` with `changeSound` true, the worker makes the next draft, and it comes back to review. With music and voice both off the next draft is the video with no sound, and nothing is charged. With no model chosen for a part, the draft is made without it (`unavailable`). When sound was to be made and none could be, the task fails and can be run again.",
  })
  @ApiDataResponse(TaskWorkDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`ai_video_closed\`: videos are off (flag \`ai_video\`). ${refusals}` })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: as an ask's sound: `sound.voice.on` (`unavailable`), `sound.voice.language` or `sound.voice.voice` (`isIn`), `sound.voice.script` (`maxLength`: longer than this video holds), a mood over 120 characters." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`task_not_in_review`: the draft is not in review. `video_sound_unchangeable`: the video without its sound is no longer kept; ask for changes (`task_askChanges`) to have the whole video made again." })
  async changeSound(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("taskId", ParseUUIDPipe) taskId: string, @Body() body: ChangeVideoSoundDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.work.changeSound(caller.workspaceId!, taskId, user.id, body.sound);
  }
}
