-- CreateTable
CREATE TABLE "account_gift_views" (
    "gift_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "seen_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_gift_views_pkey" PRIMARY KEY ("gift_id","user_id")
);

-- CreateIndex
CREATE INDEX "account_gift_views_user_id_idx" ON "account_gift_views"("user_id");

-- AddForeignKey
ALTER TABLE "account_gift_views" ADD CONSTRAINT "account_gift_views_gift_id_fkey" FOREIGN KEY ("gift_id") REFERENCES "account_gifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_gift_views" ADD CONSTRAINT "account_gift_views_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

