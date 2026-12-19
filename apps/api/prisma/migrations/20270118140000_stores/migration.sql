-- A workspace's store (docs/features/sites/request-path.md): for now its id and its slug, the first
-- label of its host. One per workspace; deleted with it. A new table, no row changes.
CREATE TABLE "stores" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id"),
    -- The same shape the API checks (modules/core/sites/domain/slug-rules.ts): a slug is a DNS label.
    CONSTRAINT "stores_slug_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") <= 63)
);

CREATE UNIQUE INDEX "stores_workspace_id_key" ON "stores"("workspace_id");
CREATE UNIQUE INDEX "stores_slug_key" ON "stores"("slug");

ALTER TABLE "stores" ADD CONSTRAINT "stores_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
