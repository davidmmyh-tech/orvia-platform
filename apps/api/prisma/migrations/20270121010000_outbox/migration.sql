-- The outbox (docs/features/outbox.md).
CREATE TABLE "outbox_messages" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "sent_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),

    CONSTRAINT "outbox_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "outbox_messages_due_at_idx" ON "outbox_messages"("due_at");
CREATE INDEX "outbox_messages_failed_at_idx" ON "outbox_messages"("failed_at");
CREATE INDEX "outbox_messages_sent_at_idx" ON "outbox_messages"("sent_at");
