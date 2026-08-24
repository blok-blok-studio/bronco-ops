import assert from "node:assert/strict";
import test from "node:test";

import { smsEnabled, twilioRestCredentials } from "./sms.js";

const account = {
  TWILIO_ACCOUNT_SID: "AC00000000000000000000000000000000",
  TWILIO_NUMBER: "+16825550123",
};

test("outbound SMS prefers API-key credentials", () => {
  const env = {
    ...account,
    TWILIO_API_KEY: "SK00000000000000000000000000000000",
    TWILIO_API_SECRET: "api-secret",
    TWILIO_AUTH_TOKEN: "account-auth-token",
  };

  assert.deepEqual(twilioRestCredentials(env), {
    username: env.TWILIO_API_KEY,
    password: env.TWILIO_API_SECRET,
    kind: "api-key",
  });
  assert.equal(smsEnabled(env), true);
});

test("a partial API-key pair fails closed", () => {
  const env = {
    ...account,
    TWILIO_API_KEY: "SK00000000000000000000000000000000",
    TWILIO_AUTH_TOKEN: "account-auth-token",
  };

  assert.equal(twilioRestCredentials(env), null);
  assert.equal(smsEnabled(env), false);
});

test("the account Auth Token remains a legacy outbound fallback", () => {
  const env = { ...account, TWILIO_AUTH_TOKEN: "account-auth-token" };

  assert.deepEqual(twilioRestCredentials(env), {
    username: env.TWILIO_ACCOUNT_SID,
    password: env.TWILIO_AUTH_TOKEN,
    kind: "auth-token",
  });
  assert.equal(smsEnabled(env), true);
});

test("outbound SMS requires an account SID and sending number", () => {
  const apiCredentials = {
    TWILIO_API_KEY: "SK00000000000000000000000000000000",
    TWILIO_API_SECRET: "api-secret",
  };

  assert.equal(smsEnabled(apiCredentials), false);
  assert.equal(smsEnabled({ ...account, ...apiCredentials, TWILIO_NUMBER: "" }), false);
});
