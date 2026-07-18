-- Unsubscribe support: per-subscriber token for tamper-proof links, plus a
-- suppression timestamp. Existing rows get a random token backfilled.
ALTER TABLE "NewsletterEntry" ADD COLUMN "token" TEXT;
UPDATE "NewsletterEntry" SET "token" = md5(random()::text || clock_timestamp()::text || email);
ALTER TABLE "NewsletterEntry" ALTER COLUMN "token" SET NOT NULL;
CREATE UNIQUE INDEX "NewsletterEntry_token_key" ON "NewsletterEntry"("token");

ALTER TABLE "NewsletterEntry" ADD COLUMN "unsubscribedAt" TIMESTAMP(3);
