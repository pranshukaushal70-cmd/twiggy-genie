ALTER TABLE "Confirmation" ADD COLUMN "contextHash" TEXT;

CREATE TABLE "GenieApproval" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "confirmationIdHash" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "highValueChallengeHash" TEXT,
    "highValueApprovedAt" TIMESTAMP(3),
    "supersededAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GenieApproval_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GenieApproval_approval_order_check" CHECK (
        "highValueApprovedAt" IS NULL OR
        ("approvedAt" IS NOT NULL AND "highValueChallengeHash" IS NOT NULL AND "highValueApprovedAt" >= "approvedAt")
    )
);

CREATE UNIQUE INDEX "GenieApproval_confirmationIdHash_key" ON "GenieApproval"("confirmationIdHash");
CREATE INDEX "GenieApproval_conversationId_supersededAt_idx" ON "GenieApproval"("conversationId", "supersededAt");
ALTER TABLE "GenieApproval" ADD CONSTRAINT "GenieApproval_confirmationIdHash_fkey"
    FOREIGN KEY ("confirmationIdHash") REFERENCES "Confirmation"("idHash") ON DELETE CASCADE ON UPDATE CASCADE;
