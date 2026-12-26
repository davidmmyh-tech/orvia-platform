-- What is put on a picture or a video after it is made (docs/features/ai-media.md, What goes on;
-- plan 17, stage 5): the choice lives in the task's brief (JSON, no column). A draft keeps what
-- was chosen and left off, and why.

-- AlterTable: the items a draft was to carry and does not (`[{ picture, item, why }]`). Null on
-- every row there is: nothing was put on before.
ALTER TABLE "task_drafts" ADD COLUMN     "left_off" JSONB;
