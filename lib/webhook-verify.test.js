import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { verifyStripeSignature } from "./webhook-verify";

const body = JSON.stringify({ id: "evt_bronco", type: "invoice.paid" });

function signature(secret, timestamp, value = body) {
  return createHmac("sha256", secret).update(`${timestamp}.${value}`).digest("hex");
}

test("accepts a current Stripe signature", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_bronco";
  const timestamp = Math.floor(Date.now() / 1000);
  assert.equal(
    await verifyStripeSignature(body, `t=${timestamp},v1=${signature(process.env.STRIPE_WEBHOOK_SECRET, timestamp)}`),
    true
  );
});

test("accepts any valid v1 signature during Stripe secret rotation", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_bronco";
  const timestamp = Math.floor(Date.now() / 1000);
  const valid = signature(process.env.STRIPE_WEBHOOK_SECRET, timestamp);
  assert.equal(
    await verifyStripeSignature(body, `t=${timestamp},v1=bad-signature,v1=${valid}`),
    true
  );
});

test("rejects stale or tampered Stripe events", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_bronco";
  const stale = Math.floor(Date.now() / 1000) - 301;
  assert.equal(
    await verifyStripeSignature(body, `t=${stale},v1=${signature(process.env.STRIPE_WEBHOOK_SECRET, stale)}`),
    false
  );

  const timestamp = Math.floor(Date.now() / 1000);
  assert.equal(
    await verifyStripeSignature(body, `t=${timestamp},v1=${signature(process.env.STRIPE_WEBHOOK_SECRET, timestamp, "tampered")}`),
    false
  );
});
