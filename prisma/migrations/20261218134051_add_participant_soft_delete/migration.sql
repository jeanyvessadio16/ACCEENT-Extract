-- AlterTable
ALTER TABLE "participants" ADD COLUMN     "deleted_at" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "participants_deleted_at_idx" ON "participants"("deleted_at");
