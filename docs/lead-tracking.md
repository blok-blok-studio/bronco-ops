# Lead tracking

How Bronco Ops knows where a lead came from, what happened to it, and which
records are only tests. Shipped October 2026.

## Lead sources

The New Job form and every intake path file a job under one source:

| Source | Means |
| --- | --- |
| Google LSA | Came through Google Local Services Ads (pay per lead). Carries an optional LSA lead ID. |
| Google Search | Clicked a paid Google Search ad (the PPC campaigns). |
| Google Organic | Found us on Google without an ad: the organic listing, Maps, the Business Profile. |
| Website | The contact form on broncoplumbingdfw.com. |
| Call, Missed Call, Referral, Instagram DM, Membership | Unchanged. |

Jobs filed before this under plain "Google" keep that label. Nothing rewrites
history, and Reports shows "Google" as its own row until those jobs age out.

Integrations may spell a source loosely. `normalizeSource` in `lib/leads.js`
folds "LSA", "Local Services Ads", "Google Ads", "PPC", "SEO", "organic" and
the like onto the three canonical names, so Reports does not grow a row per
spelling. Anything it does not recognise is stored as typed.

## Posting a lead from outside (LSA relay, Zapier, ChatGPT)

`POST https://ops.broncoplumbingdfw.com/api/actions` with JSON. No login.

```json
{
  "action": "createBookingJob",
  "args": {
    "form": {
      "name": "Jane Smith",
      "phone": "8175551234",
      "email": "jane@example.com",
      "address": "123 Main St",
      "city": "Fort Worth",
      "service": "Water heater",
      "desc": "No hot water since this morning",
      "window": "Today",
      "urgent": false,
      "source": "Google LSA",
      "lsaLeadId": "1234567890",
      "smsConsent": false,
      "test": false
    }
  }
}
```

- `name` (2+ chars) and `phone` (7+ digits) are required. Everything else is optional.
- `source`: one of the names above. Loose spellings are normalised.
- `lsaLeadId`: the lead ID from the LSA dashboard. Letters, digits, dashes; up to 64 chars.
- `smsConsent`: send `false` unless the customer opted in to texts. LSA leads have not.
- `test`: `true` keeps the job out of Reports. A customer name containing the word "test" does the same automatically.
- Response: `{"ok": true, "result": "<public job token>"}`.

Every lead posted this way lands in the New column, writes a notification and
pings the crew by text. There is no dry-run flag; use `test: true`.

## Lost leads

An inquiry that will not become work is marked lost from the job sheet
("Didn't book · mark this lead lost"), available while the job is New or
Scheduled. It asks for a reason:

Price too high · No answer / went quiet · Went with someone else · Out of
service area · Not a job we do · Spam / wrong number · Duplicate lead · Other
(note required)

Marking lost sets `lostAt`, `lostReason` and `lostNote` on the job. The job
leaves the board and calendar the way an archived job does, stays in the
customer's history, and counts in Reports as a lead that was lost. "Reopen"
on the job sheet puts it back in New.

This is deliberately not a status value. The board derives its back/forward
buttons from the position of a status in its column list, so a status it does
not know about degrades badly (see the archive migration for the same
reasoning).

Delete still exists for records that should never have been created.

## Test records

`Job.isTest` marks a record as a test. Set by:

- the "Test record" checkbox on the New Job form,
- `test: true` on an API post,
- a customer name containing the word "test" (word-bounded, so Testa is safe),
- the "Test record" switch on the job sheet, either way, after the fact.

Test jobs stay on the board with a TEST badge and behave like any job
(texts, quotes, invoices all work). They are left out of:

- Reports: every stat, the source table, tech performance, lost leads,
- each tech's "Your numbers" scoreboard,
- the Money view totals and ledger,
- the money ledger CSV export.

## Why a text said "Not delivered"

Each failed outbound text now records why. The thread shows it next to
"Not delivered", and the crew notification says it in words.

| Shown | Cause | What to do |
| --- | --- | --- |
| Number on file isn't a valid mobile number | The phone typed on the job does not normalise to E.164 (nine digits, an extension, letters). Nothing was sent. | Fix the number on the customer, then text again. The New Job form now warns before saving. |
| Not a mobile number (landline?) | Twilio refused the send: the number is a landline. | Call them. |
| Landline or can't receive texts | Carrier receipt 30006. Same thing, found later. | Call them. |
| Phone off or unreachable | Carrier receipt 30003. | Try again later or call. |
| Number unknown or inactive | Carrier receipt 30005. | Confirm the number with the customer. |
| Filtered as spam by the carrier | Carrier receipt 30007. Usually a link or wording the carrier dislikes. | Resend with plainer wording; if it persists, check the A2P campaign. |
| They blocked texts from us (STOP) | Twilio-side opt-out we did not know about. | Call them. |
| Our number isn't A2P registered | 30034. Registration lapsed. | Twilio console, Trust Hub. |
| Our texting number doesn't match the Twilio account | 21660. `TWILIO_NUMBER` is not owned by the account `TWILIO_ACCOUNT_SID` names (number released, moved to a subaccount, or the env var changed). Every text fails, including crew pings. | Twilio console, Phone Numbers: confirm which number the account owns, then set `TWILIO_NUMBER` (and the SID/API key) in Vercel to match. This was the cause of every "Not delivered" booking confirmation in October 2026. |
| Twilio error NNNNN | Anything else. | Look the code up on twilio.com. |

Texts that failed before this shipped show "Not delivered" with no reason;
their cause was never stored. `scripts/sms-delivery-audit.mts` lists every
failed outbound text with the stored reason (and the shape of the phone
number for the older ones), masked, without changing anything:

```
node --env-file=.env --experimental-strip-types scripts/sms-delivery-audit.mts
```
