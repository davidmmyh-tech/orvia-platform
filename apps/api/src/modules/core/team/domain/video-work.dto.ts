/** What the Videographer's studio routes take and answer (docs/features/videos.md). The task itself is answered as any task's work (`TaskWorkDto`). */
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsDefined, ValidateNested } from "class-validator";
import { PRODUCT_PHOTOS_MAX, PRODUCT_PHOTOS_RECOMMENDED } from "./product-rules";
import { StoryboardDto, VideoSoundDto } from "./task-brief.dto";
import { CLIP_SECONDS, VIDEO_PICTURES_MAX, VIDEO_SCENES_DEFAULT, VIDEO_SCENES_MAX, VIDEO_SHAPE_IDS, type VideoShape } from "./video-rules";
import { MUSIC_MOOD_MAX, VOICE_CHARS_PER_SECOND, VOICE_LANGUAGES, VOICE_SCRIPT_MAX, type VoiceLanguage } from "./video-sound-rules";

/** An ask for a video is its storyboard: the scenes in order, the shape, whether it loops, its sound and what should happen in the whole of it. */
export class AskVideoDto extends StoryboardDto {}

/** A video's sound, to make again on the video as it is. */
export class ChangeVideoSoundDto {
  @ApiProperty({ type: VideoSoundDto, description: "The sound the video is to have." })
  @IsDefined()
  @ValidateNested()
  @Type(() => VideoSoundDto)
  sound: VideoSoundDto;
}

export class VideoMusicOptionsDto {
  @ApiProperty({ description: "Music can be made now: staff chose a music model. False: a video asked with music is made without it, and says so on its draft (`sound.music` `unavailable`); never a failure." })
  available: boolean;

  @ApiProperty({ description: "The longest mood, in characters.", example: MUSIC_MOOD_MAX })
  moodMax: number;
}

export class VideoVoiceChoiceDto {
  @ApiProperty({ description: "What an ask names it by (`sound.voice.voice`).", example: "nour" })
  key: string;

  @ApiProperty({ description: "Its name, as the speech model gives it. Not translated.", example: "Nour" })
  name: string;

  @ApiProperty({ enum: VOICE_LANGUAGES, enumName: "VoiceLanguage", isArray: true, description: "The languages it is offered for." })
  languages: VoiceLanguage[];
}

export class VideoVoiceOptionsDto {
  @ApiProperty({ description: "A voiceover can be made now: staff chose a speech model with a voice for Arabic or English. False: none is offered, and an ask with one is refused (`sound.voice.on`, `unavailable`)." })
  available: boolean;

  @ApiProperty({ enum: VOICE_LANGUAGES, enumName: "VoiceLanguage", isArray: true, description: "The languages a voice is offered for now." })
  languages: VoiceLanguage[];

  @ApiProperty({ enum: VOICE_LANGUAGES, enumName: "VoiceLanguage", description: "The language a voiceover starts in: the workspace's content language, Arabic unless it is English only." })
  languageDefault: VoiceLanguage;

  @ApiProperty({ type: [VideoVoiceChoiceDto], description: "The voices to choose among, in the speech model's order. The first offered for a language is used when none is chosen." })
  voices: VideoVoiceChoiceDto[];

  @ApiProperty({ description: "How much a voice says in a second, in characters with their spaces: a script may be this many for each second of the video.", example: VOICE_CHARS_PER_SECOND })
  charsPerSecond: number;

  @ApiProperty({ description: "The longest script whatever the video, in characters.", example: VOICE_SCRIPT_MAX })
  scriptMax: number;
}

export class VideoSoundOptionsDto {
  @ApiProperty({ type: VideoMusicOptionsDto })
  music: VideoMusicOptionsDto;

  @ApiProperty({ type: VideoVoiceOptionsDto })
  voice: VideoVoiceOptionsDto;
}

export class VideoShapeDto {
  @ApiProperty({ enum: VIDEO_SHAPE_IDS, enumName: "VideoShape" })
  id: VideoShape;

  @ApiProperty({ description: "The video's width in this shape, in pixels.", example: 720 })
  width: number;

  @ApiProperty({ description: "The video's height in this shape, in pixels.", example: 1280 })
  height: number;
}

export class VideoProductOptionsDto {
  @ApiProperty({ description: "A product scene can be made now: a video can, and the image model in use takes a photo to draw from. False: with pictures off (flag `ai_media`) the ask is refused (`ai_media_closed`); otherwise it is taken and left waiting." })
  available: boolean;

  @ApiProperty({ description: "The most photos of the product an ask takes with the image model in use. Zero when it takes none.", example: PRODUCT_PHOTOS_MAX })
  maxPhotos: number;

  @ApiProperty({ description: "How many photos give the image model enough to work from.", example: PRODUCT_PHOTOS_RECOMMENDED })
  recommendedPhotos: number;

  @ApiProperty({ description: "How many product scenes a storyboard starts with.", example: VIDEO_SCENES_DEFAULT })
  scenesDefault: number;

  @ApiProperty({ description: "The most product scenes one video has: each is a still and a clip.", example: VIDEO_SCENES_MAX })
  scenesMax: number;

  @ApiProperty({ description: "How long each scene's clip is, in seconds, with the model in use: a video of n scenes is n times this long.", example: CLIP_SECONDS })
  secondsPerScene: number;
}

export class VideoOptionsDto {
  @ApiProperty({ description: "A video can be made now: the switch `ai_video` is on, a video model is set and priced, and the AI gate is open. False: an ask is refused while the switch is off (`ai_video_closed`), and otherwise taken and left waiting." })
  available: boolean;

  @ApiProperty({ description: "The most picture scenes one video has: each is a clip.", example: VIDEO_PICTURES_MAX })
  picturesMax: number;

  @ApiProperty({ description: "How long each picture's clip is, in seconds, with the model in use: a video of n pictures is n times this long.", example: CLIP_SECONDS })
  secondsPerPicture: number;

  @ApiProperty({ type: [VideoShapeDto], description: "The shapes a video can be asked in, the default first." })
  shapes: VideoShapeDto[];

  @ApiProperty({ type: VideoProductOptionsDto, description: "What a product scene (a scene of kind `product`) can be asked with now." })
  product: VideoProductOptionsDto;

  @ApiProperty({ type: VideoSoundOptionsDto, description: "What a video's sound can be asked with now: whether music can be made, and the voices a voiceover can be spoken in." })
  sound: VideoSoundOptionsDto;
}
