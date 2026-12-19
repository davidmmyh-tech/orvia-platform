-- A store's preview link (docs/features/sites/preview.md): one token, made the first time the
-- link is asked for and replaced when it is reset. Null until then.
ALTER TABLE "stores" ADD COLUMN "preview_token" TEXT;
CREATE UNIQUE INDEX "stores_preview_token_key" ON "stores"("preview_token");
