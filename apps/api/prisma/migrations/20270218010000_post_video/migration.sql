-- A post's video (docs/features/videos.md, In a post): the Videographer's, sent in the picture's place.

-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "video_file_id" UUID;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_video_file_id_fkey" FOREIGN KEY ("video_file_id") REFERENCES "workspace_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
