import { NextResponse } from "next/server";
import { verifyElevenLabsSignature } from "@/lib/webhook-verify";
import { recordAiIntake, aiCallSeen, markAiCallSeen } from "@/lib/server/ops";

// ElevenLabs post-call webhook. Configure in the agent's workspace settings
// (Agents → Settings → Webhooks) pointing at this route; the shared secret
// goes in ELEVENLABS_WEBHOOK_SECRET. Fires a few seconds after the AI
// receptionist hangs up, with the transcript and the data-collection fields
// the agent gathered — which become the board job Colton calls back on.
export async function POST(req) {
  if (!process.env.ELEVENLABS_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "ElevenLabs webhook is not configured. Set ELEVENLABS_WEBHOOK_SECRET." }, { status: 503 });
  }
  const rawBody = await req.text();
  const ok = await verifyElevenLabsSignature(rawBody, req.headers.get("elevenlabs-signature"));
  if (!ok) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (payload?.type !== "post_call_transcription") {
    // Audio and failure events aren't used; acknowledge so retries stop.
    return NextResponse.json({ received: true });
  }
  const data = payload.data || {};

  // Idempotency: a retry (we 500 on intake failure so ElevenLabs retries)
  // or a replay inside the signature tolerance window must not double-book
  // the job or double-text the customer.
  const conversationId = String(data.conversation_id || "");
  if (await aiCallSeen(conversationId)) {
    return NextResponse.json({ received: true });
  }

  // caller_phone is the dynamic variable we set at register-call time — the
  // one field we control end-to-end. Metadata shapes are the fallback.
  const phone =
    data.conversation_initiation_client_data?.dynamic_variables?.caller_phone ||
    data.metadata?.phone_call?.external_number ||
    data.metadata?.phone_call?.from_number ||
    "";

  // data_collection_results entries can be {value} objects or raw values
  // depending on field type; flatten defensively.
  const collected = data.analysis?.data_collection_results || {};
  const fields = {};
  for (const [key, entry] of Object.entries(collected)) {
    const value = entry && typeof entry === "object" && "value" in entry ? entry.value : entry;
    if (value != null) fields[key] = String(value);
  }

  const transcriptLines = Array.isArray(data.transcript)
    ? data.transcript
        .filter((t) => t?.message)
        .map((t) => `${t.role === "agent" ? "AI" : "Caller"}: ${t.message}`)
    : [];

  if (phone) {
    try {
      await recordAiIntake({
        phone,
        fields,
        summary: data.analysis?.transcript_summary || "",
        transcriptLines,
      });
    } catch (e) {
      // 500 so ElevenLabs retries — a transient DB error must not lose the lead.
      console.error("ai intake failed:", e?.message);
      return NextResponse.json({ error: "intake failed" }, { status: 500 });
    }
    await markAiCallSeen(conversationId);
  }
  return NextResponse.json({ received: true });
}
