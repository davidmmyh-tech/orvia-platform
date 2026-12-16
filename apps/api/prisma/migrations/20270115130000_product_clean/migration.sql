-- The Product designer: the product cut out of each photo before a 3D model is made, and working files kept out of the workspace's files.
ALTER TABLE "campaign_tasks" ADD COLUMN "clean_file_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];
ALTER TABLE "workspace_files" ADD COLUMN "working" BOOLEAN NOT NULL DEFAULT false;
