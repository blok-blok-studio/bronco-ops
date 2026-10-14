-- Lead tracking: attribution, test records and lost leads.
-- Every column is nullable or defaulted, so no existing row changes meaning
-- and the code that is live when this applies keeps working untouched.
ALTER TABLE "Job" ADD COLUMN "lsaLeadId" TEXT;
ALTER TABLE "Job" ADD COLUMN "isTest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN "lostAt" TIMESTAMP(3);
ALTER TABLE "Job" ADD COLUMN "lostReason" TEXT;
ALTER TABLE "Job" ADD COLUMN "lostNote" TEXT;
