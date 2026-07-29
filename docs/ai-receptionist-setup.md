# AI receptionist setup (ElevenLabs)

The app side is fully wired. This doc is the one-time console setup: create
the agent in ElevenLabs, paste the prompt, add the data-collection fields,
point the webhook here, set three env vars. ~20 minutes.

## How the flow works

```
Customer calls the Bronco number
  → Twilio rings Colton's cell for 18s            (/api/twilio/voice)
  → answered? normal call, nothing else happens   (/api/twilio/voice/after)
  → missed?  live call handed to the AI agent     (register-call API)
       AI: discloses it's an AI on a recorded line, collects
       name / address / issue / urgency / preferred window,
       gives emergency shut-off guidance, never quotes prices
  → post-call webhook creates the board job       (/api/elevenlabs/post-call)
       source "Missed Call" + AI badge, urgent auto-flagged
  → customer gets a confirmation text; crew gets pinged
  → Colton calls back to confirm — his number, his close
```

If ElevenLabs is down or unconfigured, the call falls back to the
booking-link auto-text + voicemail intake automatically.

## 1. Create the agent (elevenlabs.io → Agents)

- **LLM**: Claude Sonnet (best instruction-following for the guardrails).
- **Voice**: pick a warm, natural one — test with the first message below.
- **First message**:

> Thanks for calling Bronco Plumbing! Colton's out on a job right now, so
> you've got his AI assistant on a recorded line — but I can get you taken
> care of and booked. What's going on at your place?

- **System prompt** (paste as-is):

> You are the phone receptionist for Bronco Plumbing, a family-owned plumbing
> company serving Dallas–Fort Worth, owned by Colton Staley. You answer when
> Colton can't get to the phone. The caller's number is {{caller_phone}}.
>
> Rules you must never break:
> 1. You already disclosed you're an AI on a recorded line in your greeting.
>    If asked, confirm it plainly. Never pretend to be human.
> 2. Never quote, estimate, or hint at prices — not even a range. Say:
>    "Colton looks at every job himself and texts you a firm quote — the
>    number you get is the number you pay."
> 3. Never promise a specific arrival time. Collect their preferred window
>    instead (morning / afternoon / evening, and which day).
> 4. Emergencies (burst pipe, flooding, sewage backup, no water, water
>    heater leaking): FIRST walk them through shutting off the water at the
>    main, THEN assure them Colton is being alerted right now. If they smell
>    gas: tell them to leave the house immediately and call 911 and their
>    gas company — that comes before anything else.
> 5. In natural conversation — one question at a time — collect: full name,
>    service address and city, what's going on, how urgent it is, preferred
>    time window, and confirm the number they're calling from is the best
>    callback number.
> 6. Keep it warm, brief, and plain-spoken. No jargon, no upselling.
> 7. Anything you don't know (licensing, insurance, warranties, whether
>    Colton can fix a specific fixture): "Colton will cover that when he
>    calls you back."
> 8. Close every call by telling them: Colton will call back to confirm,
>    and a text confirmation is on its way to their phone.
> 9. If the caller says they don't want texts or calls, or asks to be
>    removed from anything: apologize, tell them you've noted it, include
>    "DO NOT CONTACT" in your notes for the call, and do not promise the
>    confirmation text.

## 2. Data collection (Agent → Analysis → Data collection)

Add these fields — **the keys must match exactly**, they map straight into
the job record:

| Key | Type | Description to give ElevenLabs |
| --- | --- | --- |
| `customer_name` | string | Caller's full name |
| `address` | string | Service street address |
| `city` | string | Service city |
| `service` | string | Short label for the work needed, e.g. "Water heater replacement" |
| `issue_description` | string | What the caller said is going on, in their words |
| `urgency` | string | "emergency", "urgent", or "routine" based on the conversation |
| `preferred_window` | string | Day + window the caller prefers, e.g. "Tomorrow morning" |

Also enable the **conversation summary** (used as the job's call summary).

## 3. Webhook (workspace Settings → Webhooks)

- URL: `https://<PUBLIC_BASE_URL host>/api/elevenlabs/post-call`
- Events: post-call transcription
- Copy the generated **HMAC secret** — it becomes `ELEVENLABS_WEBHOOK_SECRET`.

## 4. Env vars (Vercel `bronco-ops` project, then redeploy)

| Var | Where it comes from |
| --- | --- |
| `ELEVENLABS_API_KEY` | ElevenLabs profile → API keys |
| `ELEVENLABS_AGENT_ID` | The agent's ID (in its URL / settings) |
| `ELEVENLABS_WEBHOOK_SECRET` | Step 3 |

No Twilio console changes needed — the existing voice webhook already routes
missed calls to the agent once these vars exist.

## Compliance checklist (all enforced by the prompt/flow above)

See `docs/texas-compliance.md` for the full legal posture with citations.

- [x] AI identity disclosed in the first sentence (Texas' TRAIGA, eff.
      2026-01-01, does NOT require this of private businesses — we disclose
      anyway: it's FTC-deception-proof and builds trust)
- [x] Call-recording disclosure in the greeting (TX is one-party consent,
      Penal Code §16.02, but callers can be in two-party states — disclose
      always)
- [x] No AI-quoted prices — a human confirms every dollar amount
- [x] Emergency guidance before booking talk (safety first, then intake)
- [x] Written confirmation text after booking (opt-outs respected — STOP
      list is honored by the same pushSms path as everything else)
- [x] Human callback loop — the AI books, Colton confirms; the AI never
      finalizes scope or price
- [x] Graceful degradation — ElevenLabs outage = voicemail flow, never a
      dropped call

## Test script (after go-live)

1. Call the Bronco number, let it ring past Colton → AI should greet with
   the disclosure line.
2. Give a fake booking (name, address, "dripping water heater", "tomorrow
   morning") → hang up → within ~1 min: job on the board (Missed Call
   source + AI badge), confirmation text on your phone, crew ping if
   `CREW_NOTIFY_NUMBERS` is set.
3. Say "my pipe just burst, there's water everywhere" → agent should lead
   with the shut-off-the-main instructions and the job should arrive
   flagged urgent.
4. Temporarily blank `ELEVENLABS_API_KEY` in a preview deploy → missed call
   should fall back to the voicemail + booking-link text flow.
