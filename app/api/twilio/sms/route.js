import { NextResponse } from "next/server";

// Twilio SMS webhook. Point the Twilio number's "A message comes in" hook here.
// Production flow: run the inbound text through the Claude API with Bronco's
// rules (never quote prices, never claim to be human, escalate urgent leaks),
// reply via TwiML, and log the thread on the job in the database.
export async function POST() {
  if (!process.env.TWILIO_AUTH_TOKEN) {
    return NextResponse.json(
      { error: "Twilio is not configured yet. Set TWILIO_AUTH_TOKEN, TWILIO_ACCOUNT_SID, TWILIO_NUMBER, ANTHROPIC_API_KEY." },
      { status: 503 }
    );
  }
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>Thanks for texting Bronco Plumbing! This is the automated assistant. Colton will follow up personally. If this is an active leak, shut your water off at the main and call (682) 540-5053.</Message>
</Response>`;
  return new NextResponse(twiml, { headers: { "Content-Type": "text/xml" } });
}
