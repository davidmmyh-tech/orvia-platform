-- A product scene video (docs/features/videos.md): a video that shows one product in a scene,
-- each scene's opening still drawn from the product's photos; and the pictures a video stopped for.

-- AlterTable: how many scenes a product scene has (null: a video made from its pictures), the
-- person's scene example, and the pictures that show a person's face when a video stopped for one.
ALTER TABLE "campaign_tasks" ADD COLUMN     "scenes" INTEGER,
ADD COLUMN     "scene_file_id" UUID,
ADD COLUMN     "face_file_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];
