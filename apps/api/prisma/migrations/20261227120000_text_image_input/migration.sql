-- Image input on the text port (plan 08 step 5 part 3): whether a model reads pictures, and how many a call sent.
ALTER TABLE "ai_model_rates" ADD COLUMN "images" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ai_calls" ADD COLUMN "image_count" INTEGER NOT NULL DEFAULT 0;
