// Shared TwiML helpers for the Twilio voice webhooks.

import { NextResponse } from "next/server";

export function twimlResponse(inner) {
  return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?>\n<Response>${inner}</Response>`, {
    headers: { "Content-Type": "text/xml" },
  });
}

// Voicemail leg, used when nobody answers the forward (and as the whole call
// flow if FORWARD_TO_NUMBER isn't set). The transcription callback turns the
// voicemail into a board job; the caller is told a text is coming because
// recordMissedCall fires the booking-link auto-text before this plays.
export function voicemailTwiml() {
  const base = process.env.PUBLIC_BASE_URL || "";
  return `
  <Say>Hi, you've reached Bronco Plumbing. We're on a job right now. Leave your name, address, and what's going on after the tone, and Colton will call you right back. We're also texting you a link to book a time that works for you.</Say>
  <Record maxLength="120" transcribe="true" transcribeCallback="${base}/api/twilio/transcription" />
  <Say>Got it — Colton will call you back shortly. Thanks for calling Bronco Plumbing.</Say>`;
}
