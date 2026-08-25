# Paste-into-AI brief: Bronco Ops post-payment review survey

Paste this whole file into your AI coding agent as the first message, with the
`bronco-ops` repo open. It is self-contained — the agent does not need any other
context.

---

## Context

You are working in `blok-blok-studio/bronco-ops`, a **live production** job
management app for Bronco Plumbing (Next.js App Router, Prisma, Postgres, hosted
on Vercel). Real customers get real texts from this system and real payments are
recorded in it. Treat every change as production-affecting.

A change has already been written, reviewed, merged and pushed to `main`
(commit `49937cf`, merged as `14e2b79`). **The code is done. Do not rewrite it.**
Your job is to finish the rollout safely and verify it works.

### What the change does

Marking a job paid used to text the customer a Google review link
unconditionally. That handed a review form to unhappy customers too. It now asks
for a rating first and only routes a happy customer to Google:

1. Job is marked paid → customer is texted: *"Thanks for choosing Bronco
   Plumbing! Quick favor: how did we do today? Reply with a number from 1 to 5,
   where 5 is great."* The job gets `review.askedAt` stamped on it.
2. Customer replies `5` → texted the review link. Ops notification only.
3. Customer replies `1`–`4` → texted an apology with **no link**, saying Colton
   will reach out. An Ops notification is written **and** the crew is texted with
   the customer's name, phone, address and job.
4. Customer replies anything else → normal inbound message, goes to the crew.
5. Customer never replies → nothing. There is no follow-up nag.

The five-star threshold is the client's explicit instruction, not a guess. Do not
soften it to 4+.

### Relevant code (all in `lib/server/ops.js`)

| Lines | What |
|---|---|
| 665-691 | `markPaid` — stamps `review.askedAt`, sends the ask |
| 853-857 | `REVIEW_TOP_RATING` (5), `REVIEW_REPLY_WINDOW_MS` (14 days) |
| 859-869 | The three customer-facing message bodies |
| 876-893 | `parseRating`, `awaitingRating` |
| 898-924 | `handleReviewReply` — records the rating, branches, alerts the crew |
| 990-1013 | `recordInboundSms` — matches the reply to the right job, dispatches |

Schema: `Job.review` is a nullable `Json?` holding
`{ askedAt, rating, ratedAt }`. Migration is
`prisma/migrations/20260825120000_job_review/migration.sql`, a single
`ALTER TABLE "Job" ADD COLUMN "review" JSONB`.

---

## Task 1 — Run the migration (blocking, do this first)

```bash
npx prisma migrate deploy
```

**Why this is urgent and cannot be deferred:** `markPaid` writes `review` on the
same call that records the payment, and it writes it *before*
`prisma.payment.create`. If the code is serving traffic before the column
exists, `prisma.job.update` throws, the whole op aborts, and **every mark-paid
fails with no payment row written**. If the merge has already deployed, this is
actively broken right now and the migration is the fix.

Confirm afterwards that the column exists and that `prisma migrate status`
reports no pending migrations.

The migration is additive and nullable, so it is safe on a live table and needs
no backfill. Existing paid jobs keep `review = null`, which correctly means "was
never asked".

## Task 2 — Check the crew notification list (blocking)

The low-rating alert goes out via `notifyCrewSms`, which reads
`CREW_NOTIFY_NUMBERS` (comma-separated) and is a **silent no-op when that env var
is empty or unset**. If Colton's cell is not in it, an unhappy customer gets the
apology text and nobody at Bronco ever hears about it.

Check the production env on Vercel. Report what you find. Do not add or change
the number yourself — ask first, because you need to confirm which cell is his.

Numbers that don't normalize to E.164 are dropped silently, so verify the format
too (`+1XXXXXXXXXX`).

## Task 3 — Verify end to end on staging

With `TWILIO_*` and `CREW_NOTIFY_NUMBERS` pointed at test numbers, not Colton's:

1. Mark a job paid → ask text arrives, `review.askedAt` is set, `Payment` row is
   written.
2. Reply `5` → review link arrives, **no** crew text, Ops notification says the
   link was sent, `review.rating` is `5`.
3. Reply `2` on a second job → apology arrives with **no link**, crew text
   arrives carrying name / phone / address / job, Ops notification written.
4. Reply `5 minutes out` on a third → treated as a normal message, lands on the
   thread, normal crew notification, no survey handling.
5. Text `STOP` then `YES` from a number with an open survey → re-enrollment
   confirmation, **not** a rating. (Keyword handling runs before the rating
   check and must stay that way.)
6. Reply `4` twice → the second reply is a normal message, not a second alert.

Regression check: `markPaid` must still write the `Payment` row when Twilio is
unreachable. The send sits inside `pushSms`, which catches and flags the message
rather than rolling back the payment. Verify that still holds.

## Task 4 — Report back

Tell me: migration applied yes/no, `CREW_NOTIFY_NUMBERS` contents (masked is
fine), which of the six checks passed, and anything that surprised you.

---

## Guardrails

- **Do not change the customer-facing message copy.** All three strings were
  approved by the client. If something reads wrong to you, flag it, don't edit
  it.
- **Do not change the five-star threshold.**
- **Do not repoint the review link.** It currently goes to `{PUBLIC_BASE_URL}/review`,
  which carries the Google review button plus a newsletter capture. Sending
  five-star customers straight to `GOOGLE_REVIEW_URL` is a live open question for
  Chase, not a call for you to make.
- **Do not reset, seed, drop or re-baseline the database.** This repo has a real
  `prisma/migrations` history — stay on `migrate deploy`, never `migrate reset`
  or `db push`.
- **Do not touch the Twilio A2P campaign, webhook URLs, or the number config.**
  Those are covered separately in `docs/A2P-HANDOFF.md` and have their own open
  decisions.
- **Do not relax the "bare rating only" parsing.** `"5 minutes out"` and `"3 of
  the faucets still drip"` must keep reaching the crew as normal messages. The
  failure mode of getting this wrong is silently swallowing a customer
  complaint into a survey bucket.
- If you hit something ambiguous, stop and ask rather than guessing. This is a
  live system with a live client on the other end of it.

## Nice to have, only if the blocking tasks are done and verified

`review.rating` is recorded on every job but has no crew UI — it currently
surfaces only as a one-off notification, so a rating Colton misses in the moment
is effectively gone. Surfacing it on the job card in Ops would fix that.
`review` is already exposed on `shapeJob` (`lib/server/ops.js:123`) and is
deliberately **not** on `shapePublicJob`, because it must never reach someone
holding a public job link. Keep it that way.
