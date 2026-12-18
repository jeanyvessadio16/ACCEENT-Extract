-- Add split name columns first so existing full_name data is preserved
ALTER TABLE "users"
ADD COLUMN "first_name" TEXT,
ADD COLUMN "last_name" TEXT;

UPDATE "users"
SET
  "first_name" = CASE
    WHEN position(' ' IN btrim("full_name")) > 0 THEN split_part(btrim("full_name"), ' ', 1)
    ELSE btrim("full_name")
  END,
  "last_name" = CASE
    WHEN position(' ' IN btrim("full_name")) > 0 THEN NULLIF(btrim(substring(btrim("full_name") FROM position(' ' IN btrim("full_name")) + 1)), '')
    ELSE NULL
  END
WHERE "full_name" IS NOT NULL;

ALTER TABLE "users" DROP COLUMN "full_name";
