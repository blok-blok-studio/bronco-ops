-- Archive marker for jobs that have been paid and are done being looked at.
-- Nullable with no default, so every existing row stays unarchived and the
-- board looks exactly the same the moment this lands. Nothing reads the
-- column until the sweep and the board filter ship with it.
--
-- Deliberately a timestamp rather than a new "archived" status value: the
-- board derives its back/forward buttons from the position of a job's status
-- in its column list, and a status it does not know about degrades badly.
ALTER TABLE "Job" ADD COLUMN "archivedAt" TIMESTAMP(3);

-- The nightly sweep scans on (status, archivedAt) and the board reads
-- archivedAt on every job it renders.
CREATE INDEX "Job_archivedAt_idx" ON "Job"("archivedAt");
CREATE INDEX "Job_status_archivedAt_idx" ON "Job"("status", "archivedAt");
