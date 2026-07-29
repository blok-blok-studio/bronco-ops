import { NextResponse } from "next/server";
import { verifyTwilioSignature } from "@/lib/webhook-verify";
import { twimlResponse, voicemailTwiml, xmlEscape } from "@/lib/server/twiml";
import { publicBase } from "@/lib/server/sms";

// Twilio Voice webhook. Point the Twilio number's "A call comes in" hook here
// (absolute URL on PUBLIC_BASE_URL's domain). Flow: ring Colton's cell for
// 18s; the Dial's action URL (/api/twilio/voice/after) decides what happens
// next — hang up if he answered, voicemail + missed-call auto-text if not.
// Without the action attribute TwiML would fall through to the voicemail
// prompt even after a completed call.
export async function POST(req) {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    return NextResponse.json(
      { error: "Twilio is not configured yet. Set TWILIO_AUTH_TOKEN, TWILIO_ACCOUNT_SID, TWILIO_NUMBER, FORWARD_TO_NUMBER, PUBLIC_BASE_URL." },
      { status: 503 }
    );
  }
  const params = await req.formData();
  if (!(await verifyTwilioSignature(req, params))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  const forward = process.env.FORWARD_TO_NUMBER;
  if (!forward) {
    // No forward target configured: the whole call is the voicemail flow.
    return twimlResponse(voicemailTwiml());
  }
  // callerId is the company number so Colton knows to answer "Bronco
  // Plumbing"; the customer's real number is on the job/notification.
  return twimlResponse(`
  <Dial timeout="18" callerId="${xmlEscape(process.env.TWILIO_NUMBER || "")}" action="${xmlEscape(`${publicBase()}/api/twilio/voice/after`)}">
    <Number>${xmlEscape(forward)}</Number>
  </Dial>`);
}
