# Bronco Ops — Post-Payment Review Survey Handoff

**Date:** 2026-08-25
**Repo:** `blok-blok-studio/bronco-ops`
**On `main` at:** `14e2b79` (merge of `feature/post-payment-review-survey`, commit `49937cf`)

Companion doc: `docs/A2P-HANDOFF.md` covers the number identity problem, keyword
handling, and the A2P campaign. Nothing in here changes any of that.

---

## 0. Do these first

**A. Run the migration before this code serves production traffic.**

```bash
cd bronco-ops
npx prisma migrate deploy
```

This applies `prisma/migrations/20260825120000_job_review`, a single additive
nullable column. It is not optional and it is not safe to defer: `markPaid`
writes `review` on the same call that records the payment (`lib/server/ops.js:669`).
If the deploy lands before the column exists, `prisma.job.update` throws, the
op aborts before `prisma.payment.create`, and **every mark-paid fails with no
payment row written**. Migration first, then deploy.

**B. Confirm Colton's cell is in `CREW_NOTIFY_NUMBERS` (production).**

The low-rating alert goes out through `notifyCrewSms`, which is a silent no-op
when that list is empty or unset. If his number isn't in it, an unhappy
customer gets the apology text and nobody at Bronco ever hears about it. Value
is a comma-separated list of numbers; anything that doesn't normalize to E.164
is dropped.

---

## 1. What changed and why

Paying a job used to fire the Google review link unconditionally:

> "Thanks for choosing Bronco Plumbing! One quick link before we go: leave us a
> Google review and grab free seasonal tips… "

That handed a review form to every customer including the unhappy ones. On the
25 Aug call Colton asked for the pattern he'd seen elsewhere: ask for a rating
first, and only route a happy customer to Google. His threshold, verbatim: "if
it's anything less than a five star, I would want it to say Colton will reach
out to you or somebody from our team will reach out to you."

He also asked to be notified by **text or in Bronco Ops, not email** — he is
rarely in his inbox.

---

## 2. The flow

| Step | Trigger | What happens |
|---|---|---|
| 1 | Job marked paid | Rating ask texted to the customer; `review.askedAt` stamped on the job |
| 2a | Customer replies `5` | Review link texted; Ops notification, no crew text |
| 2b | Customer replies `1`–`4` | Apology texted (**no link**); Ops notification **and** crew text with the customer's details |
| 2c | Customer replies anything else | Normal inbound message: lands on the thread, crew notified as usual |
| 2d | Customer never replies | Nothing. There is no nag follow-up |

The rating is recorded on the job as `review.rating` either way, so the data is
there if we ever want to report on it.

---

## 3. Message copy

Change these in one place each (`lib/server/ops.js:859-869`). They are short
enough to be single segments except where noted.

**The ask** — `smsReviewAsk()`, sent from `markPaid`:

> Thanks for choosing Bronco Plumbing! Quick favor: how did we do today? Reply with a number from 1 to 5, where 5 is great.

**Five stars** — `smsReviewThanks()`:

> That means a lot, thank you! If you have 30 seconds, a Google review is the biggest help you can give a small shop like ours: {PUBLIC_BASE_URL}/review

**Four or less** — `smsReviewApology()`:

> Thanks for being straight with us. That is not the standard we hold ourselves to. Colton will reach out to you shortly to make it right.

**Crew alert on four or less** — two segments, internal only:

> Bronco Ops: {name} rated the {service} job {rating}/5. No review link was sent.
> {phone}
> {address}, {city}
> Job: {service}

The link in the five-star message points at the existing `/review` page, which
carries the Google review button plus the newsletter capture. Pointing it
straight at `GOOGLE_REVIEW_URL` (`components/ReviewQrPopup.jsx:6`) instead would
convert marginally better and lose the newsletter signup. That is a one-line
change if Chase decides to switch it — do not switch it unilaterally.

---

## 4. Reply parsing

`parseRating` (`lib/server/ops.js:876`) accepts, case-insensitively and ignoring
trailing punctuation:

- `5`, `4`, `3`, `2`, `1`
- `five`, `four`, `three`, `two`, `one`
- `5 stars`, `5 star`, `5/5`, `5 out of 5`
- `★★★★★` / `⭐⭐⭐⭐⭐` (counts the glyphs)

**Only a bare rating counts.** `"5 minutes out"` and `"3 of the faucets still
drip"` are real messages and go to the crew untouched. This is deliberate and
worth preserving — the failure mode of getting it wrong is swallowing a
customer complaint into a survey bucket.

Three ordering rules that matter:

- STOP / START / HELP are handled **before** the rating check, so an opted-out
  customer texting `YES` still re-enrolls rather than being read as a rating.
- The reply is matched to **the job that asked for it**, not to whatever job is
  open (`lib/server/ops.js:990-996`). The survey goes out on payment, so by then
  the job's status is `paid` and the pre-existing "first non-paid job" pick
  would have landed the answer on an unrelated open job.
- A request expires after **14 days** (`REVIEW_REPLY_WINDOW_MS`). Past that a
  stray `5` is just a text.

Replies go out through `pushSms`, so they land on the job thread and opt-outs
are still honored.

---

## 5. Schema

```prisma
model Job {
  // …
  review          Json?
}
```

```sql
-- prisma/migrations/20260825120000_job_review/migration.sql
ALTER TABLE "Job" ADD COLUMN "review" JSONB;
```

Shape:

```json
{ "askedAt": "2026-08-25T18:04:11.000Z", "rating": 5, "ratedAt": "2026-08-25T18:19:02.000Z" }
```

`askedAt` alone means the survey is out and unanswered. Existing paid jobs have
`review = null`, so nobody who paid before this shipped is retroactively in the
survey window.

`review` is exposed on `shapeJob` (`lib/server/ops.js:123`) and deliberately
**not** on `shapePublicJob` — it must not reach anyone holding a public job
link. There is no crew UI for it yet; see §7.

---

## 6. Where the code lives

All in `lib/server/ops.js`:

| Lines | What |
|---|---|
| 665-691 | `markPaid` — stamps `review.askedAt`, sends the ask |
| 853-857 | `REVIEW_TOP_RATING`, `REVIEW_REPLY_WINDOW_MS` |
| 859-869 | The three message bodies |
| 876-893 | `parseRating`, `awaitingRating` |
| 898-924 | `handleReviewReply` — records the rating, branches, alerts |
| 990-1013 | `recordInboundSms` — job matching and dispatch |

---

## 7. What's needed next

| # | Item | Owner | Blocking? |
|---|---|---|---|
| 1 | `npx prisma migrate deploy` against production | backend | **yes, before deploy** |
| 2 | Confirm Colton's cell is in `CREW_NOTIFY_NUMBERS` | backend | **yes** — alert is silent without it |
| 3 | End-to-end test on staging (§8) | backend | recommended before Colton sees it |
| 4 | Surface `review.rating` on the job card in Ops | frontend | no |
| 5 | Decide `/review` page vs direct Google link (§3) | Chase | no |
| 6 | Everything in `docs/A2P-HANDOFF.md` §8 | see that doc | see that doc |

Item 4 is worth doing soon. The rating is recorded on every job but currently
only visible as a one-off notification, so a rating Colton misses in the moment
is effectively gone from the UI.

---

## 8. Test checklist

On staging, with `TWILIO_*` and `CREW_NOTIFY_NUMBERS` pointed at test numbers:

1. Mark a job paid → the ask text arrives, `review.askedAt` is set, payment row
   is written.
2. Reply `5` → review link arrives, no crew text, Ops notification says the link
   was sent, `review.rating` is `5`.
3. Reply `2` from a second job → apology arrives with **no link**, crew text
   arrives with name/number/address, Ops notification written.
4. Reply `5 minutes out` on a third → no survey handling, message on the thread,
   normal crew notification.
5. Text `STOP` then `YES` from a number with an open survey → re-enrollment
   confirmation, not a rating.
6. Reply `4` twice → the second reply is a normal message, not a second alert
   (`awaitingRating` returns false once `rating` is set).

Regression check while you're in there: `markPaid` must still write the
`Payment` row when Twilio is unreachable. The send is inside `pushSms`, which
catches, so a carrier failure flags the message and does not roll back payment.
