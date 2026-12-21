-- What a store's shoppers searched for and did not find: the words and how many times a day.
CREATE TABLE "store_missed_searches" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "words" TEXT NOT NULL,
    "times" INTEGER NOT NULL,

    CONSTRAINT "store_missed_searches_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "store_missed_searches_day_idx" ON "store_missed_searches"("day");
CREATE UNIQUE INDEX "store_missed_searches_store_id_day_words_key" ON "store_missed_searches"("store_id", "day", "words");

ALTER TABLE "store_missed_searches" ADD CONSTRAINT "store_missed_searches_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
