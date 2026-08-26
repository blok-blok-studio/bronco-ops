-- Reuse Stripe customers across Bronco jobs and make webhook payment writes
-- idempotent. PostgreSQL unique indexes allow multiple NULL rows, so existing
-- cash/check payments remain valid.
ALTER TABLE "Customer" ADD COLUMN "stripeCustomerId" TEXT;

CREATE UNIQUE INDEX "Customer_stripeCustomerId_key" ON "Customer"("stripeCustomerId");
CREATE UNIQUE INDEX "Payment_stripeId_key" ON "Payment"("stripeId");
