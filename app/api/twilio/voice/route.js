import { NextResponse } from "next/server";

// Twilio Voice webhook. Point the Twilio number's "A call comes in" hook here.
// Production flow: ring Colton's cell first (Dial), on no-answer hand off to
// the AI assistant (ElevenLabs voice + Claude API dialog), transcribe, then
// create the job and send the text-back.
export async function POST() {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    return NextResponse.json(
      { error: "Twilio is not configured yet. Set TWILIO_AUTH_TOKEN, TWILIO_ACCOUNT_SID, TWILIO_NUMBER, FORWARD_TO_NUMBER." },
      { status: 503 }
    );
  }
  const forward = process.env.FORWARD_TO_NUMBER;
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial timeout="18" callerId="${process.env.TWILIO_NUMBER || ""}">${forward}</Dial>
  <Say>Hi, you have reached Bronco Plumbing. I am Colton's A I assistant. He is on a job right now, but I can get you taken care of. Please tell me what is going on after the tone, with your name, address and callback number.</Say>
  <Record maxLength="120" transcribe="true" transcribeCallback="/api/twilio/transcription" />
</Response>`;
  return new NextResponse(twiml, { headers: { "Content-Type": "text/xml" } });
}
