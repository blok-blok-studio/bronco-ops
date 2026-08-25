-- Post-payment review flow. Holds when the rating was asked for and what the
-- customer answered: { askedAt, rating, ratedAt }. Nullable and additive, so
-- existing rows and the running deploy are unaffected.
ALTER TABLE "Job" ADD COLUMN "review" JSONB;
