-- The Videographer (docs/features/videos.md): a task that makes one video from pictures.

-- AlterEnum: a task's work is a video. Not used in this migration, so it may be added inside its transaction.
ALTER TYPE "task_make" ADD VALUE 'video';

-- AlterTable: a video's shape. Null: the default shape, and every task that is not a video.
ALTER TABLE "campaign_tasks" ADD COLUMN     "format" "DesignFormat";
