-- What every store's site has whatever its template (docs/features/sites/templates.md): the
-- announcement line, the social links and the four policies. Kept with the store, apart from a
-- template's own settings, so it stays when the store changes its template. Null: nothing written.
ALTER TABLE "stores" ADD COLUMN "site_content" JSONB;
