import { NextResponse } from "next/server";
import { verifyTwilioSignature } from "@/lib/webhook-verify";
import { twimlResponse, voicemailTwiml } from "@/lib/server/twiml";
import { recordMissedCall } from "@/lib/server/ops";

// Dial-result leg of the voice flow (the <Dial action> URL). Twilio calls
// this after the forward attempt ends. Answered call: nothing left to do.
// Missed call: log it, fire the booking-link auto-text, drop to voicemail.
export async function POST(req) {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    return NextResponse.json({ error: "Twilio is not configured" }, { status: 503 });
  }
  const params = await req.formData();
  if (!(await verifyTwilioSignature(req, params))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  const dialStatus = String(params.get("DialCallStatus") || "");
  if (dialStatus === "completed" || dialStatus === "answered") {
    return twimlResponse("<Hangup/>");
  }
  const from = String(params.get("From") || "");
  if (from) {
    await recordMissedCall({ from }).catch((e) => console.error("missed-call record failed:", e?.message));
  }
  return twimlResponse(voicemailTwiml());
}
