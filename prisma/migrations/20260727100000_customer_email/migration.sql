-- Email capture at intake. Consent is stored separately from the address so
-- the marketing list only ever pulls customers who explicitly opted in
-- (CAN-SPAM: an address collected for a job is not permission to market to it).
ALTER TABLE "Customer" ADD COLUMN "email" TEXT,
ADD COLUMN "emailConsent" BOOLEAN NOT NULL DEFAULT false;
