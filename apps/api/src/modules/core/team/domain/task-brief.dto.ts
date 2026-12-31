/**
 * A task's brief as the routes take and answer it (docs/features/plan-and-tasks.md, Briefs): the
 * shape of task-brief-rules.ts, documented for Swagger and checked on the way in. What a route
 * takes is read again by the one reader (`readBrief`), so what is stored is what it built.
 */
import { POST_DESIGNS, type PostDesign } from "@/modules/core/files/files.module";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { DESIGN_FORMAT_IDS, DESIGN_PICTURES_MAX, type DesignFormat } from "./design-rules";
import { PAGE_KIND_IDS, type PageKind } from "./page-kinds";
import { POST_MIX_IDS, type PostMix } from "./post-kinds";
import { POSTS_PER_DRAFT_MAX } from "./post-rules";
import { PICTURE_PRODUCTS_MAX } from "./picture-products";
import { PRODUCT_PHOTOS_MAX } from "./product-rules";
import { END_CARD_SECONDS, ON_ITEMS, ON_LANGUAGES, ON_PLACE_DEFAULT, ON_PLACES, ON_TEXT_MAX, type OnItem, type OnLanguage, type OnPlace, PICTURE_ON_ITEMS } from "./put-on-rules";
import { BRIEF_LINE_MAX, PAGE_SECTIONS_MAX, SCENE_KINDS, type SceneKind, STORYBOARD_SCENES_MAX } from "./task-brief-rules";
import { VIDEO_NOTE_MAX, VIDEO_SHAPE_DEFAULT, VIDEO_SHAPE_IDS, type VideoShape } from "./video-rules";
import { VIDEO_SHOT_IDS, type VideoShot } from "./video-shots";
import { MUSIC_MOOD_MAX, VOICE_KEY_MAX, VOICE_LANGUAGES, VOICE_SCRIPT_MAX, type VoiceLanguage } from "./video-sound-rules";

const oneLine = ({ value }: { value: unknown }) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : value);

export class VideoMusicDto {
  @ApiProperty({ description: "The video has light instrumental music under it. On unless said otherwise; off by default for a video that loops (`loop`), which plays muted where it is shown. While no music model can be used the video is made without music, and that is not a failure (`videoWork_options`, `sound.music.available`).", example: true })
  @IsBoolean()
  on: boolean;

  @ApiPropertyOptional({ maxLength: MUSIC_MOOD_MAX, description: "The music's mood in a line: the feeling, the pace, an instrument or two. Empty: the Videographer takes it from the campaign's direction and the store's look. Never a song, an artist or a style named after one: music is always original and instrumental.", example: "Calm and warm, soft piano, unhurried" })
  @IsOptional()
  @Transform(oneLine)
  @IsString()
  @MaxLength(MUSIC_MOOD_MAX)
  mood?: string;
}

export class VideoVoiceDto {
  @ApiProperty({ description: "The video has a voiceover: one voice reading a script over the whole video. Off unless asked for.", example: false })
  @IsBoolean()
  on: boolean;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: VOICE_SCRIPT_MAX, description: "The words to speak, the person's own, spoken exactly as written. Null or empty: the Videographer writes the script, to the storyboard and the video's length. At most 13 characters for each second of the video (`videoWork_options`, `sound.voice.charsPerSecond`): a longer one is refused when a person sends it (`sound.voice.script`, `maxLength`).", example: "هدية الشتا جاهزة. اطلبها النهارده." })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(VOICE_SCRIPT_MAX)
  script?: string | null;

  @ApiPropertyOptional({ enum: VOICE_LANGUAGES, enumName: "VoiceLanguage", description: "The language it is spoken in. `ar` is Egyptian Arabic, always. Left out: the language of the workspace's content, Arabic unless it is English only." })
  @IsOptional()
  @IsIn(VOICE_LANGUAGES)
  language?: VoiceLanguage;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: VOICE_KEY_MAX, description: "The voice, by its key among those offered (`videoWork_options`, `sound.voice.voices`). Null: the first one offered for the language.", example: "nour" })
  @IsOptional()
  @IsString()
  @MaxLength(VOICE_KEY_MAX)
  voice?: string | null;
}

/** A video's sound, as decided with its storyboard (docs/features/videos.md, Sound). */
export class VideoSoundDto {
  @ApiProperty({ type: VideoMusicDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => VideoMusicDto)
  music: VideoMusicDto;

  @ApiProperty({ type: VideoVoiceDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => VideoVoiceDto)
  voice: VideoVoiceDto;
}

/** What is chosen to go on a piece after it is made (docs/features/ai-media.md, What goes on). Every value is read from its source when the piece is made; one that is missing is left off and said on the draft (`leftOff`). */
export class OnChoiceDto {
  @ApiProperty({ enum: ON_ITEMS, enumName: "OnItem", isArray: true, description: "What is put on, drawn in the list's own order. `productName` and `price` read the store's product (`productId`), `offer` a discount of the store (`discountId`), `storeAddress` the store's public address or else the brief's link, `whatsapp` the number the store takes orders on, `text` the one free line (`text`); `logo` is for a video's end card only (a picture carries the logo already). An item that names nothing to read is dropped." })
  @IsArray()
  @ArrayUnique()
  @IsIn(ON_ITEMS, { each: true })
  items: OnItem[];

  @ApiPropertyOptional({ maxLength: ON_TEXT_MAX, description: "The one free line, drawn as written: the only words on the piece that have no source.", example: "Order before Friday" })
  @IsOptional()
  @Transform(oneLine)
  @IsString()
  @MaxLength(ON_TEXT_MAX)
  text?: string;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true, description: "The product of the store's catalog whose name and price are drawn (`putOn_options`, `products`)." })
  @IsOptional()
  @IsUUID()
  productId?: string | null;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true, description: "The store's discount the offer is worded from (`putOn_options`, `discounts`)." })
  @IsOptional()
  @IsUUID()
  discountId?: string | null;

  @ApiPropertyOptional({ enum: ON_LANGUAGES, enumName: "OnLanguage", nullable: true, description: "The language it is drawn in. Null or left out: the language of the workspace's content (`putOn_options`, `languageDefault`)." })
  @IsOptional()
  @IsIn(ON_LANGUAGES)
  language?: OnLanguage | null;
}

export class PictureOnDto extends OnChoiceDto {
  @ApiProperty({ enum: PICTURE_ON_ITEMS, enumName: "PictureOnItem", isArray: true, description: "As `OnChoiceDto.items`, without `logo`." })
  declare items: OnItem[];

  @ApiPropertyOptional({ enum: ON_PLACES, enumName: "OnPlace", default: ON_PLACE_DEFAULT, description: "`headline`: a designed post, the picture in a shaped window (or as the whole of it) with its words on the brand's colour, in the design picked (`design`) or the campaign's look's. `band`: across the bottom of the picture. `corner`: a card in the bottom corner at the end of the line (right in English, left in Arabic)." })
  @IsOptional()
  @IsIn(ON_PLACES)
  place?: OnPlace;

  @ApiPropertyOptional({ enum: POST_DESIGNS, enumName: "PostDesign", description: "With `headline`: the design the post is laid in (`putOn_options`, `designs`). Left out: the campaign's look gives its own designs to its pictures, in turn." })
  @IsOptional()
  @IsIn(POST_DESIGNS)
  design?: PostDesign;
}

export class VideoEndDto extends OnChoiceDto {
  @ApiProperty({ description: `The video ends on a card: a still frame in the brand's colours and fonts with the chosen items, shown for ${String(END_CARD_SECONDS)} seconds after the last scene and counted in the video's length. Never on a video that loops.`, example: true })
  @IsBoolean()
  on: boolean;
}

export class VideoOnDto {
  @ApiPropertyOptional({ description: "The business's logo sits at the top for the whole video, on the side it has on every picture of its campaign. Left out: on, and off for a video that loops. With no logo in the brand kit it is left off and the draft says so.", example: true })
  @IsOptional()
  @IsBoolean()
  logo?: boolean;

  @ApiPropertyOptional({ type: VideoEndDto, description: "The end card. Left out: none." })
  @IsOptional()
  @ValidateNested()
  @Type(() => VideoEndDto)
  end?: VideoEndDto;
}

export class PictureProductDto {
  @ApiProperty({ type: String, nullable: true, maxLength: 200, description: "The product's name: as the brief lists it, or as the person writes it. Null: not named.", example: "Classic tote" })
  @IsOptional()
  @Transform(oneLine)
  @IsString()
  @MaxLength(200)
  name: string | null;

  @ApiProperty({ type: [String], format: "uuid", maxItems: PRODUCT_PHOTOS_MAX, description: "The person's photos of this very product, pictures of the workspace's files: what it is drawn from. Empty: it is not shown, since a product is never drawn without a photo of it." })
  @IsArray()
  @ArrayMaxSize(PRODUCT_PHOTOS_MAX)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  photos: string[];
}

export class PictureBriefDto {
  @ApiProperty({ minLength: 1, maxLength: BRIEF_LINE_MAX, description: "What the picture shows, in a line. How it is composed and lit is the Designer's.", example: "The gift set on a table laid for a winter dinner" })
  @Transform(oneLine)
  @IsString()
  @MinLength(1)
  @MaxLength(BRIEF_LINE_MAX)
  shows: string;

  @ApiProperty({ type: () => [PictureProductDto], maxItems: PICTURE_PRODUCTS_MAX, description: "The products it shows, one or several together, each drawn from its own photos and never from another's. Empty: a generic picture in the brand's identity, with no product." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PICTURE_PRODUCTS_MAX)
  @ValidateNested({ each: true })
  @Type(() => PictureProductDto)
  products: PictureProductDto[];

  @ApiProperty({ enum: DESIGN_FORMAT_IDS, enumName: "DesignFormat", nullable: true, description: "Its shape. Null: the Designer chooses it from the channel of the post it goes with." })
  @IsOptional()
  @IsIn(DESIGN_FORMAT_IDS)
  format: DesignFormat | null;

  @ApiPropertyOptional({ type: PictureOnDto, nullable: true, description: "What is put on the picture after it is drawn, by plain image work in the brand's fonts and colours. Null or left out: nothing but the logo." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PictureOnDto)
  on?: PictureOnDto | null;
}

export class SceneBriefDto {
  @ApiProperty({ enum: SCENE_KINDS, enumName: "SceneKind", description: "`picture`: a picture brought to life (`fileId`, or in a plan `picture`). `product`: the product from its reference photos (`photos`) placed in the setting `line` describes." })
  @IsIn(SCENE_KINDS)
  kind: SceneKind;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true, description: "A picture scene: the picture, one of the workspace's files (a photo, a design the team made)." })
  @IsOptional()
  @IsUUID()
  fileId?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, maximum: DESIGN_PICTURES_MAX, description: "A picture scene of a plan's video, in place of `fileId`: the n-th picture of the Designer's task the video waits for, from 1. One that task did not make is left out of the video.", example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DESIGN_PICTURES_MAX)
  picture?: number | null;

  @ApiPropertyOptional({ type: [String], format: "uuid", maxItems: PRODUCT_PHOTOS_MAX, description: "A product scene: photos of the product, its references, the main one first. At least one: a product's look is never made up." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PRODUCT_PHOTOS_MAX)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  photos?: string[];

  @ApiPropertyOptional({ maxLength: BRIEF_LINE_MAX, description: "A picture scene: what happens in it. A product scene: the setting (where the product stands, what is around it, the light and the mood). Empty when a person asking directly leaves it to the Videographer.", example: "On a wooden counter in morning light, steam rising behind it" })
  @IsOptional()
  @Transform(oneLine)
  @IsString()
  @MaxLength(BRIEF_LINE_MAX)
  line?: string;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true, description: "A product scene: one picture of the workspace's files as an example of a scene to follow (its setting, light, mood and framing; never its product, text, logo or people). It is not shown in the video." })
  @IsOptional()
  @IsUUID()
  example?: string | null;

  @ApiPropertyOptional({ enum: VIDEO_SHOT_IDS, enumName: "VideoShot", description: "How the scene is filmed: one unbroken shot with one movement. Left out: the Videographer decides. Not read for a film a page's scroll plays.", example: "push" })
  @IsOptional()
  @IsIn(VIDEO_SHOT_IDS)
  shot?: VideoShot;
}

export class StoryboardDto {
  @ApiPropertyOptional({ enum: VIDEO_SHAPE_IDS, enumName: "VideoShape", default: VIDEO_SHAPE_DEFAULT, description: "The video's shape: `tall` (9:16, reels and stories), `square` (1:1) or `wide` (16:9). Every picture is cut to it around its centre. Left out: tall." })
  @IsOptional()
  @IsIn(VIDEO_SHAPE_IDS)
  shape?: VideoShape;

  @ApiPropertyOptional({ default: false, description: "The video is made to play round and round. Best effort: the Videographer is told to end where it began; no model is asked for a seamless loop." })
  @IsOptional()
  @IsBoolean()
  loop?: boolean;

  @ApiPropertyOptional({ description: "The video is a film a store's page plays by its scroll, forward and back: its scenes are the key moments of one unbroken shot, each clip moves from one moment to the next (`n` scenes make `n - 1` clips), and it has no sound, no logo, no end card and no loop, whatever is sent. With a video model that takes no last picture, or an image model that takes one picture alone, it is one clip from its first moment. Answered only when true." })
  @IsOptional()
  @IsBoolean()
  scroll?: boolean;

  @ApiPropertyOptional({ maxLength: VIDEO_NOTE_MAX, description: "What should happen in the whole video. Empty in a plan, whose line says it.", example: "Slow and calm, ending on the cup" })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(VIDEO_NOTE_MAX)
  note?: string;

  @ApiProperty({ type: [SceneBriefDto], minItems: 1, maxItems: STORYBOARD_SCENES_MAX, description: "The scenes, in the order of the video, each one clip. At most 6 picture scenes and 3 product scenes (`arrayMaxSize`)." })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STORYBOARD_SCENES_MAX)
  @ValidateNested({ each: true })
  @Type(() => SceneBriefDto)
  scenes: SceneBriefDto[];

  @ApiPropertyOptional({ type: VideoSoundDto, description: "The video's sound. Always answered. Left out when sent: light music on (off for a video that loops) and no voiceover. A storyboard stored before videos had sound reads the same, except on a task whose video was already made, which reads as the silent video it is." })
  @IsOptional()
  @ValidateNested()
  @Type(() => VideoSoundDto)
  sound?: VideoSoundDto;

  @ApiPropertyOptional({ type: VideoOnDto, description: "What is put on the video after it is made, by plain work: the logo and an end card. Always answered. A storyboard stored before this reads as logo on (off for a loop) and no end card, except on a task whose video was already made, which reads as the bare video it is." })
  @IsOptional()
  @ValidateNested()
  @Type(() => VideoOnDto)
  on?: VideoOnDto;
}

export class PageBriefDto {
  @ApiPropertyOptional({ enum: PAGE_KIND_IDS, enumName: "PageKind", description: "What kind of page it is: its sections and their order follow from it, unless `sections` lists others. Left out: the Web designer settles on one.", example: "offer" })
  @IsOptional()
  @IsIn(PAGE_KIND_IDS)
  kind?: PageKind;

  @ApiProperty({ maxLength: BRIEF_LINE_MAX, description: "What the page is for, in a line.", example: "Send people from the winter posts to the gift sets, and lead them to order" })
  @Transform(oneLine)
  @IsString()
  @MaxLength(BRIEF_LINE_MAX)
  purpose: string;

  @ApiProperty({ type: [String], maxItems: PAGE_SECTIONS_MAX, description: "Its sections, in order: what each must say or show, in a line. The layout and the words are the Web designer's.", example: ["The offer and until when", "The three gift sets, with their prices"] })
  @IsArray()
  @ArrayMaxSize(PAGE_SECTIONS_MAX)
  @Transform(({ value }: { value: unknown }) => (Array.isArray(value) ? value.map((each: unknown) => (typeof each === "string" ? each.replace(/\s+/g, " ").trim() : each)) : value))
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(BRIEF_LINE_MAX, { each: true })
  sections: string[];
}

/** What was decided for one task. Exactly the part of its role is set: `posts` for the Social manager, `pictures` for the Designer, `video` for the Videographer, `page` for the Web designer. */
export class TaskBriefDto {
  @ApiPropertyOptional({ type: "integer", minimum: 1, maximum: POSTS_PER_DRAFT_MAX, description: "How many posts the Social manager writes; the same post on two channels is two. Its draft is counted against it.", example: 8 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(POSTS_PER_DRAFT_MAX)
  posts?: number;

  @ApiPropertyOptional({ enum: POST_MIX_IDS, enumName: "PostMix", description: "What the posts are, with `posts`: it decides the kind of each (an offer, a tip, a worry answered), so they do not all say the same. Left out: the Social manager varies them.", example: "launch" })
  @IsOptional()
  @IsIn(POST_MIX_IDS)
  mix?: PostMix;

  @ApiPropertyOptional({ type: [PictureBriefDto], maxItems: DESIGN_PICTURES_MAX, description: "The Designer's pictures, as decided: each with what it shows." })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(DESIGN_PICTURES_MAX)
  @ValidateNested({ each: true })
  @Type(() => PictureBriefDto)
  pictures?: PictureBriefDto[];

  @ApiPropertyOptional({ type: StoryboardDto, description: "The Videographer's storyboard." })
  @IsOptional()
  @ValidateNested()
  @Type(() => StoryboardDto)
  video?: StoryboardDto;

  @ApiPropertyOptional({ type: PageBriefDto, description: "The Web designer's landing page." })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageBriefDto)
  page?: PageBriefDto;
}
