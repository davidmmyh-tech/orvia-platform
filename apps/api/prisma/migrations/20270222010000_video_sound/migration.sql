-- Sound on videos (docs/features/videos.md, Sound; plan 17, stage 4): light music by default and
-- an optional voiceover, made by a music model and a speech model staff choose.

-- AlterTable: the music model and the speech model. Null: none chosen, so videos are made without
-- music and no voiceover is offered.
ALTER TABLE "ai_settings" ADD COLUMN     "music_model" TEXT,
ADD COLUMN     "speech_model" TEXT;

-- AlterTable: a speech model's voices and the longest text it takes.
ALTER TABLE "ai_media_models" ADD COLUMN     "voices" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "text_max" INTEGER;

-- AlterTable: a video's last version without sound (a working file), and whether the changes
-- asked for are about its sound alone.
ALTER TABLE "campaign_tasks" ADD COLUMN     "silent_file_id" UUID,
ADD COLUMN     "change_sound" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: the sound a draft's video has. Null on every row there is: videos made before are silent.
ALTER TABLE "task_drafts" ADD COLUMN     "sound" JSONB;

-- AlterTable: whether a video file has sound. False on every row there is.
ALTER TABLE "workspace_files" ADD COLUMN     "sound" BOOLEAN NOT NULL DEFAULT false;
