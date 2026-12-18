-- CreateEnum
CREATE TYPE "role" AS ENUM ('admin', 'author');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "full_name" TEXT,
    "role" "role" NOT NULL DEFAULT 'author',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- Enable RLS so Supabase PostgREST does not expose the table publicly
-- (Prisma connects as the postgres role, which bypasses RLS).
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
