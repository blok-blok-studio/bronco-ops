// ElevenLabs AI receptionist. Same shape as email.js/sms.js: no SDK, one
// authenticated fetch, and a hard no-op until the ELEVENLABS_* env vars are
// set — the voice flow falls back to plain voicemail without them.
//
// Architecture: we keep our own Twilio number and ring-Colton-first TwiML.
// On a missed call we "register" the live call with ElevenLabs and return
// the TwiML they hand back, which bridges the caller to the agent over a
// websocket. The agent's post-call webhook (/api/elevenlabs/post-call)
// delivers the transcript + collected booking fields, which become the job.

export const aiReceptionistEnabled = () =>
  Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_AGENT_ID);

// Registers the in-progress Twilio call with the agent and returns TwiML to
// hand straight back to Twilio. Throws on any failure — the voice route
// catches and falls back to voicemail, so a dead ElevenLabs never eats a
// call. The 8s timeout keeps us inside Twilio's webhook response window.
export async function registerAiCall({ from, to }) {
  if (!aiReceptionistEnabled()) throw new Error("AI receptionist not configured");
  const res = await fetch("https://api.elevenlabs.io/v1/convai/twilio/register-call", {
    method: "POST",
    headers: {
      "xi-api-key": process.env.ELEVENLABS_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      agent_id: process.env.ELEVENLABS_AGENT_ID,
      from_number: from,
      to_number: to,
      direction: "inbound",
      // The agent sees these as dynamic variables; caller_phone is how the
      // post-call webhook ties the conversation back to a phone number
      // without trusting payload metadata shapes.
      conversation_initiation_client_data: {
        dynamic_variables: { caller_phone: from },
      },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`ElevenLabs ${res.status}: ${detail.slice(0, 300)}`);
  }
  const twiml = await res.text();
  if (!twiml || !twiml.includes("<")) throw new Error("ElevenLabs returned no TwiML");
  return twiml;
}
