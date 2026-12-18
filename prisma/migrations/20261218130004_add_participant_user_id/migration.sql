-- AlterTable
ALTER TABLE "participants" ADD COLUMN     "user_id" UUID;

-- CreateIndex
CREATE INDEX "participants_user_id_idx" ON "participants"("user_id");

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
