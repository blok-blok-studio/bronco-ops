import { NextResponse } from "next/server";
import { verifyTwilioSignature } from "@/lib/webhook-verify";
import { recordInboundSms } from "@/lib/server/ops";

// Twilio SMS webhook. Point the Twilio number's "A message comes in" hook
// here (absolute URL, e.g. https://ops.broncoplumbingdfw.com/api/twilio/sms).
// Customer replies land on their job's thread and the crew gets a
// notification. No auto-reply yet — Phase 4's AI rules engine answers here;
// empty TwiML acknowledges receipt so Twilio doesn't retry or error-text.
export async function POST(req) {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    return NextResponse.json(
      { error: "Twilio is not configured yet. Set TWILIO_AUTH_TOKEN, TWILIO_ACCOUNT_SID, TWILIO_NUMBER, PUBLIC_BASE_URL." },
      { status: 503 }
    );
  }
  const params = await req.formData();
  if (!(await verifyTwilioSignature(req, params))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  const from = String(params.get("From") || "");
  const body = String(params.get("Body") || "").trim();
  // MMS: a photo of the leak with no caption is still a message.
  const media = [];
  const numMedia = Math.min(Number(params.get("NumMedia")) || 0, 10);
  for (let i = 0; i < numMedia; i++) {
    const url = String(params.get(`MediaUrl${i}`) || "");
    if (url) media.push(url);
  }
  if (from && (body || media.length)) {
    await recordInboundSms({
      from,
      body,
      media,
      sid: String(params.get("MessageSid") || "") || null,
    }).catch((e) => console.error("inbound sms record failed:", e?.message));
  }
  return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response/>', {
    headers: { "Content-Type": "text/xml" },
  });
}
