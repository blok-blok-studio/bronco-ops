import { NextResponse, after } from "next/server";
import { verifyTwilioSignature } from "@/lib/webhook-verify";
import { twimlResponse, voicemailTwiml } from "@/lib/server/twiml";
import { recordAnsweredCall, recordMissedCall } from "@/lib/server/ops";
import { aiReceptionistEnabled, registerAiCall } from "@/lib/server/elevenlabs";

// Dial-result leg of the voice flow (the <Dial action> URL). Twilio calls
// this after the forward attempt ends. Answered call: nothing left to do.
// Missed call: hand the live caller to the AI receptionist (which books the
// job via the post-call webhook); if the AI is unconfigured or down, fall
// back to the booking-link auto-text + voicemail intake. A caller never
// hears dead air because of a third-party outage.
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
    // Log the answered call as a lead so phone leads (ad calls included)
    // reach the board and the ads reports without anyone typing them in.
    const caller = String(params.get("From") || "");
    const durationSec = Number(params.get("DialCallDuration") || 0);
    if (caller) {
      after(() =>
        recordAnsweredCall({ from: caller, durationSec }).catch((e) =>
          console.error("answered-call record failed:", e?.message)
        )
      );
    }
    return twimlResponse("<Hangup/>");
  }
  // Notifications, crew texts and the booking-link auto-text run after the
  // response: Twilio's voice webhook deadline is ~15s and a slow downstream
  // send must never cost the caller their call.
  const from = String(params.get("From") || "");
  const to = String(params.get("To") || params.get("Called") || "");
  if (from && aiReceptionistEnabled()) {
    try {
      const twiml = await registerAiCall({ from, to });
      after(() =>
        recordMissedCall({ from, aiHandling: true }).catch((e) =>
          console.error("missed-call record failed:", e?.message)
        )
      );
      return new NextResponse(twiml, { headers: { "Content-Type": "text/xml" } });
    } catch (e) {
      console.error("AI receptionist unavailable, falling back to voicemail:", e?.message);
    }
  }
  if (from) {
    after(() =>
      recordMissedCall({ from }).catch((e) => console.error("missed-call record failed:", e?.message))
    );
  }
  return twimlResponse(voicemailTwiml());
}
