import { NextResponse } from "next/server";
import { verifyTwilioSignature } from "@/lib/webhook-verify";
import { recordVoicemail } from "@/lib/server/ops";

// Voicemail transcription callback (the <Record transcribeCallback> URL).
// Fires a minute or two after the caller hangs up. The transcript becomes a
// message on the caller's open job, or a brand-new "Missed Call" job when
// there isn't one — after-hours voicemails turn into board leads on their own.
export async function POST(req) {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    return NextResponse.json({ error: "Twilio is not configured" }, { status: 503 });
  }
  const params = await req.formData();
  if (!(await verifyTwilioSignature(req, params))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  const from = String(params.get("From") || params.get("Caller") || "");
  // The recording link lands in crew notes as a URL — Twilio-hosted only.
  let recordingUrl = null;
  try {
    const u = new URL(String(params.get("RecordingUrl") || ""));
    if (u.protocol === "https:" && u.hostname.endsWith(".twilio.com")) recordingUrl = u.toString();
  } catch {
    // absent or not a URL
  }
  if (from) {
    await recordVoicemail({
      from,
      transcript: String(params.get("TranscriptionText") || ""),
      recordingUrl,
    }).catch((e) => console.error("voicemail record failed:", e?.message));
  }
  return new NextResponse(null, { status: 204 });
}
