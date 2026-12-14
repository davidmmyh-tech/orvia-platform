-- CreateTable
CREATE TABLE "workspace_briefs" (
    "workspace_id" UUID NOT NULL,
    "business" JSONB,
    "audience" JSONB,
    "voice" JSONB,
    "goals" JSONB,
    "channels" JSONB,
    "rules" JSONB,
    "ready_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "workspace_briefs_pkey" PRIMARY KEY ("workspace_id")
);

-- CreateTable
CREATE TABLE "brief_products" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "difference" TEXT NOT NULL,
    "price_range" TEXT,
    "link" TEXT,
    "is_key" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brief_products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "workspace_briefs_ready_at_idx" ON "workspace_briefs"("ready_at");

-- CreateIndex
CREATE INDEX "brief_products_workspace_id_created_at_idx" ON "brief_products"("workspace_id", "created_at");

-- AddForeignKey
ALTER TABLE "workspace_briefs" ADD CONSTRAINT "workspace_briefs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_briefs" ADD CONSTRAINT "workspace_briefs_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brief_products" ADD CONSTRAINT "brief_products_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

