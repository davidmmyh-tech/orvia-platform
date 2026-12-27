-- Films played by a page's scroll (docs/features/videos.md): whether a video model takes a clip's last frame, read again with its prices.
ALTER TABLE "ai_media_models" ADD COLUMN "last_frame" BOOLEAN NOT NULL DEFAULT false;

-- The fill action asks the Videographer for the template's videos (docs/features/sites/fill.md).
ALTER TABLE "store_site_fills" ADD COLUMN "with_videos" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "videos" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN "video_error" TEXT;
