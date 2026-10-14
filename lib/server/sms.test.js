import assert from "node:assert/strict";
import test from "node:test";

import { describeSmsFailure, formatPhone, normalizePhone, sendSms, smsEnabled, twilioRestCredentials } from "./sms.js";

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

test("normalizes US and international phone numbers to E.164", () => {
  assert.equal(normalizePhone("(817) 555-0139"), "+18175550139");
  assert.equal(normalizePhone("+1 817 555 0139"), "+18175550139");
  assert.equal(normalizePhone("+49 (160) 606-8293"), "+491606068293");
  assert.equal(normalizePhone("+44 20 7946 0958"), "+442079460958");
});

test("rejects ambiguous or invalid international phone numbers", () => {
  assert.equal(normalizePhone("491606068293"), null);
  assert.equal(normalizePhone("+0123456789"), null);
  assert.equal(normalizePhone("+49 call-me-now"), null);
  assert.equal(normalizePhone("+1234567890123456"), null);
});

test("formats US numbers locally and preserves international E.164", () => {
  assert.equal(formatPhone("+18175550139"), "(817) 555-0139");
  assert.equal(formatPhone("+491606068293"), "+491606068293");
});

test("logs successful Twilio acceptance without exposing the full recipient", async () => {
  const previousEnv = Object.fromEntries(
    ["TWILIO_ACCOUNT_SID", "TWILIO_NUMBER", "TWILIO_API_KEY", "TWILIO_API_SECRET", "TWILIO_AUTH_TOKEN"].map(
      (key) => [key, process.env[key]]
    )
  );
  const previousFetch = globalThis.fetch;
  const previousInfo = console.info;
  const logs = [];
  Object.assign(process.env, {
    TWILIO_ACCOUNT_SID: account.TWILIO_ACCOUNT_SID,
    TWILIO_NUMBER: account.TWILIO_NUMBER,
    TWILIO_API_KEY: "SK00000000000000000000000000000000",
    TWILIO_API_SECRET: "api-secret",
  });
  delete process.env.TWILIO_AUTH_TOKEN;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ sid: "SM00000000000000000000000000000000", status: "queued" }), {
      status: 201,
      headers: { "content-type": "application/json" },
    });
  console.info = (...args) => logs.push(args.join(" "));

  try {
    const sid = await sendSms({ to: "+491606068293", body: "Test" });
    assert.equal(sid, "SM00000000000000000000000000000000");
    assert.match(logs.join("\n"), /\[sms\] accepted/);
    assert.match(logs.join("\n"), /\*\*\*8293/);
    assert.doesNotMatch(logs.join("\n"), /\+491606068293/);
  } finally {
    globalThis.fetch = previousFetch;
    console.info = previousInfo;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("a failed text explains itself in crew words", () => {
  assert.equal(describeSmsFailure(30006), "Landline or can't receive texts");
  assert.equal(describeSmsFailure("21614"), "Not a mobile number (landline?)");
  assert.equal(describeSmsFailure("invalid-recipient"), "Number on file isn't a valid mobile number");
  assert.equal(describeSmsFailure(21660), "Our texting number doesn't match the Twilio account");
  assert.equal(describeSmsFailure(99999), "Twilio error 99999");
  assert.equal(describeSmsFailure(null), null);
});

test("a Twilio rejection carries its error code", async () => {
  const previousEnv = Object.fromEntries(
    ["TWILIO_ACCOUNT_SID", "TWILIO_NUMBER", "TWILIO_API_KEY", "TWILIO_API_SECRET", "TWILIO_AUTH_TOKEN"].map(
      (key) => [key, process.env[key]]
    )
  );
  const previousFetch = globalThis.fetch;
  const previousError = console.error;
  Object.assign(process.env, {
    TWILIO_ACCOUNT_SID: account.TWILIO_ACCOUNT_SID,
    TWILIO_NUMBER: account.TWILIO_NUMBER,
    TWILIO_API_KEY: "SK00000000000000000000000000000000",
    TWILIO_API_SECRET: "api-secret",
  });
  delete process.env.TWILIO_AUTH_TOKEN;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ code: 21614, message: "To number is not a valid mobile number", status: 400 }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  console.error = () => {};
  try {
    await assert.rejects(sendSms({ to: "+18175550139", body: "Test" }), (e) => e.code === 21614);
  } finally {
    globalThis.fetch = previousFetch;
    console.error = previousError;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
