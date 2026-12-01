-- Booked-job tracking for ads reporting. All columns nullable, so the code
-- live when this applies keeps working untouched.
ALTER TABLE "Job" ADD COLUMN "gclid" TEXT;
ALTER TABLE "Job" ADD COLUMN "gbraid" TEXT;
ALTER TABLE "Job" ADD COLUMN "wbraid" TEXT;
ALTER TABLE "Job" ADD COLUMN "bookedAt" TIMESTAMP(3);
ALTER TABLE "Job" ADD COLUMN "adsUploadedAt" TIMESTAMP(3);
ALTER TABLE "Job" ADD COLUMN "adsUploadError" TEXT;
CREATE INDEX "Job_bookedAt_idx" ON "Job"("bookedAt");

-- Backfill: every live job already at Scheduled or later counts as booked
-- from its last update. Lost and test jobs stay unbooked.
UPDATE "Job" SET "bookedAt" = "updatedAt"
WHERE "bookedAt" IS NULL AND "lostAt" IS NULL AND "isTest" = false
  AND "status" IN ('scheduled', 'in_progress', 'done', 'paid');

-- Only the current ads billing cycle (from Nov 10, 2026) is uploaded to
-- Google. Older bookings are counted here but never sent.
UPDATE "Job" SET "adsUploadedAt" = NOW(), "adsUploadError" = 'skipped: booked before Nov 10, 2026'
WHERE "bookedAt" IS NOT NULL AND "bookedAt" < '2026-11-10 06:00:00';
