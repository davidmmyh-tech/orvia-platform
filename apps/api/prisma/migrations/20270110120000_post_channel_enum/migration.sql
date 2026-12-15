-- A post's channel is a social channel from a fixed list (decided 2026-12-15), kept by the database itself:
-- what is published later is sent to the channel named here.
CREATE TYPE "PostChannel" AS ENUM ('instagram', 'facebook', 'tiktok', 'linkedin');
UPDATE "posts" SET "channel" = NULL WHERE "channel" NOT IN ('instagram', 'facebook', 'tiktok', 'linkedin');
ALTER TABLE "posts" ALTER COLUMN "channel" TYPE "PostChannel" USING "channel"::"PostChannel";
