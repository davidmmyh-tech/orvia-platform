-- A post is kept in its parts (decided 2026-12-15), so it can be published through a channel's API
-- later: the caption, the call to action and the hashtags, each on its own.
ALTER TABLE "posts" RENAME COLUMN "text" TO "caption";
ALTER TABLE "posts" ADD COLUMN "call_to_action" TEXT;
ALTER TABLE "posts" ADD COLUMN "hashtags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
