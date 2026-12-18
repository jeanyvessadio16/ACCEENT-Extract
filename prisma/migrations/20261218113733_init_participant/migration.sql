-- CreateEnum
CREATE TYPE "gender" AS ENUM ('male', 'female');

-- CreateEnum
CREATE TYPE "residence_area" AS ENUM ('urban', 'rural');

-- CreateTable
CREATE TABLE "participants" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "gender" "gender",
    "age" SMALLINT,
    "has_disability" BOOLEAN,
    "email" TEXT,
    "residence_area" "residence_area",
    "consent_given" BOOLEAN,
    "has_signed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "participants_full_name_idx" ON "participants"("full_name");

-- CreateIndex
CREATE INDEX "participants_phone_idx" ON "participants"("phone");

-- CreateIndex
CREATE INDEX "participants_email_idx" ON "participants"("email");

-- Enable RLS so Supabase PostgREST does not expose the table publicly
-- (Prisma connects as the postgres role, which bypasses RLS).
ALTER TABLE "participants" ENABLE ROW LEVEL SECURITY;
