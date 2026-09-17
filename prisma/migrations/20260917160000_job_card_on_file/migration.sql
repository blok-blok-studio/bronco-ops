-- A card kept on file as security, so a customer cannot take the work and
-- then decline to pay for it. Holds only what is safe to hold: the Stripe
-- PaymentMethod id, the brand and last four digits so the crew can recognise
-- it, and the customer's written authorisation to charge it. The card number
-- itself lives at Stripe and never touches this database.
--
-- Nullable with no default, and nothing reads it until the UI ships alongside,
-- so applying this migration on its own changes nothing.
ALTER TABLE "Job" ADD COLUMN "cardOnFile" JSONB;
