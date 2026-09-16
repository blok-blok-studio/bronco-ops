-- Per-job sales tax flag. Additive with a false default, so every existing job
-- keeps charging exactly what it charges today and no invoice already issued
-- is affected. Tax is only ever applied when this is true AND
-- STRIPE_TAX_RATE_ID is set, so applying this migration alone changes nothing.
ALTER TABLE "Job" ADD COLUMN "taxable" BOOLEAN NOT NULL DEFAULT false;
