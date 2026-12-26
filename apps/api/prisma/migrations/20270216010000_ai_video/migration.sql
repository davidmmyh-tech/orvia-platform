-- Videos (docs/features/videos.md): a third kind of media beside pictures and 3D models.

-- AlterEnum: a video the team made. Not used in this migration, so it may be added inside its transaction.
ALTER TYPE "workspace_file_kind" ADD VALUE 'generated_video';

-- AlterTable: the model that makes videos. Null: the provider's default.
ALTER TABLE "ai_settings" ADD COLUMN     "video_model" TEXT;

-- AlterTable: the shortest and the longest clip a video model makes, in seconds. Null for the other kinds.
ALTER TABLE "ai_media_models" ADD COLUMN     "seconds_min" INTEGER,
ADD COLUMN     "seconds_max" INTEGER;

-- AlterTable: how long a video is, in milliseconds. Null for anything that is not a video.
ALTER TABLE "workspace_files" ADD COLUMN     "duration_ms" INTEGER;

-- AlterTable: a video takes several calls (a clip per picture, then the join). `clip` marks those that did not end it.
ALTER TABLE "ai_calls" ADD COLUMN     "step" TEXT;
