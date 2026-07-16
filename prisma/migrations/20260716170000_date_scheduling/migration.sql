-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "reminderSent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "scheduledDate" TEXT,
ADD COLUMN     "scheduledWindow" TEXT;

