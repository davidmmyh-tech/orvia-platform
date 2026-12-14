-- AlterTable
ALTER TABLE "ai_calls" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'text';

-- AlterTable
ALTER TABLE "ai_settings" ADD COLUMN     "image_model" TEXT,
ADD COLUMN     "model_3d_model" TEXT;

-- CreateTable
CREATE TABLE "ai_media_models" (
    "model" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "prices" JSONB NOT NULL,
    "qualities" TEXT[],
    "size_min" INTEGER,
    "size_max" INTEGER,
    "size_step" INTEGER,
    "max_inputs" INTEGER NOT NULL,
    "takes_prompt" BOOLEAN NOT NULL,
    "materials" BOOLEAN NOT NULL,
    "profile" JSONB NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_media_models_pkey" PRIMARY KEY ("model")
);

