-- Every post has a day (decided 2026-12-15): the Social manager's, or the day after the post before it.
-- Posts stored without one get the same rule here: one a day from the day after they were stored, at 09:00 UTC.
UPDATE "posts" SET "scheduled_at" = date_trunc('day', "created_at") + ("position" + 1) * INTERVAL '1 day' + INTERVAL '9 hours' WHERE "scheduled_at" IS NULL;
ALTER TABLE "posts" ALTER COLUMN "scheduled_at" SET NOT NULL;
