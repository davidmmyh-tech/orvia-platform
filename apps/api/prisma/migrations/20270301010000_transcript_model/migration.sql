-- Speaking instead of typing (docs/features/ai-and-chat.md, Speaking): the model that writes a
-- spoken message down. Null: none chosen, so the chat offers no microphone.
ALTER TABLE "ai_settings" ADD COLUMN     "transcript_model" TEXT;
