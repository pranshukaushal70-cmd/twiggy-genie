ALTER TABLE "Conversation" ADD COLUMN "state" JSONB;
ALTER TABLE "ConversationMessage" ADD COLUMN "metadata" JSONB;
