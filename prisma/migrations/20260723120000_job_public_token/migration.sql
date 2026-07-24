-- Public customer links (quote/pay/contract/track) now key on this token
-- instead of the primary id. The job id is never exposed to unauthenticated
-- callers, and legacy short ids (e.g. bp-3307) can no longer be enumerated to
-- reach a job. Existing rows get a random token backfilled; new rows default
-- to a cuid via the Prisma schema default.
ALTER TABLE "Job" ADD COLUMN "publicToken" TEXT;
UPDATE "Job" SET "publicToken" = md5(random()::text || clock_timestamp()::text || "id");
ALTER TABLE "Job" ALTER COLUMN "publicToken" SET NOT NULL;
CREATE UNIQUE INDEX "Job_publicToken_key" ON "Job"("publicToken");
