import { NextResponse } from "next/server";
import { verifyTwilioSignature } from "@/lib/webhook-verify";
import { recordSmsStatus } from "@/lib/server/ops";

// Message delivery receipts (the StatusCallback URL pushSms sets on every
// outbound send). Terminal failures flag the message in the job thread and
// notify the crew so "sent" never silently means "never arrived".
export async function POST(req) {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    return NextResponse.json({ error: "Twilio is not configured" }, { status: 503 });
  }
  const params = await req.formData();
  if (!(await verifyTwilioSignature(req, params))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  await recordSmsStatus({
    sid: String(params.get("MessageSid") || params.get("SmsSid") || ""),
    status: String(params.get("MessageStatus") || params.get("SmsStatus") || ""),
    // Present on failed/undelivered receipts (30003 unreachable, 30006
    // landline, 30007 carrier filtering…). The thread shows it in words.
    errorCode: params.get("ErrorCode") ? String(params.get("ErrorCode")) : null,
  }).catch((e) => console.error("sms status record failed:", e?.message));
  return new NextResponse(null, { status: 204 });
}
