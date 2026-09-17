# Holding a card as security

Chase asked for this on 17 Sep: a way to take a card before the work starts,
"so they don't rob him and get the service done for free". A customer who lets
the job get finished and then has no way to pay is the thing this exists to
stop.

It is not the same as `docs/card-on-site.md`. That one charges a card now.
This one holds a card to charge later.

## What happens

1. Before starting, the tech taps **Hold a card before we start**.
2. They hand the phone over. The customer enters their own card into Stripe's
   iframe, ticks a sentence saying what will be charged and when, and types
   their name.
3. Nothing is charged. The card is stored at Stripe against the customer, and
   the job records the brand, last four, and who authorised it.
4. When the work is done, the crew taps **Charge this card**.

## Why a SetupIntent and not a hold

A pre-authorisation would actually reserve the funds, which is stronger. It
was not the right fit here:

- The amount has to be known when the hold is placed. Plumbing prices move
  between the quote and the finished job often enough to matter.
- Holds expire, typically in about seven days, and have to be captured before
  then or placed again.
- The customer sees a pending charge on their statement for work that has not
  happened, which generates the kind of phone call Colton does not want.

A saved card plus a written authorisation covers the realistic problem — the
customer who stalls — without any of that. If it turns out people are walking
away from declined cards rather than stalling, a hold is the upgrade, and the
same Stripe Customer and PaymentMethod plumbing supports it.

## Why charging pays the invoice

`chargeCardOnFile` calls `POST /v1/invoices/{id}/pay` with the saved
PaymentMethod rather than charging the card directly. That keeps `invoice.paid`
as the one event that records a sale, so a card on file cannot double-count
against the customer also paying the texted link — `Payment.stripeId` is
unique and the webhook is still the only thing that writes a payment row.

If the job was quoted but never invoiced, the charge raises the invoice first
with the same arithmetic `sendInvoice` uses, and texts nobody.

## The authorisation is the point

Charging a card when the customer is not in front of you is an off-session
payment, and Stripe expects prior permission for one. The job stores who
agreed, the exact time, their IP and their device, next to the card it applies
to. Without that record a disputed charge is very hard to defend.

Keep the sentence in `components/CardOnFile.jsx` plain and specific. It says
what will be charged and when, and it should keep saying that.

## What is stored, and what is not

Stored on `Job.cardOnFile`: the Stripe PaymentMethod id, brand, last four,
expiry, and the authorisation record.

Not stored, anywhere, ever: the card number, CVC, or anything that could be
used to charge the card outside Stripe. The PaymentMethod id is useless
without Bronco's secret key, and it is deliberately **not** sent to the
browser — `shapeJob` ships only brand, last four, expiry and the
authorisation.

**Releasing a card** detaches it at Stripe as well as clearing the row.
Clearing our side alone would leave it attached to the customer and still
chargeable, which is not what "release" means to anyone.

## Turning it on

Same switch as the in-person card form: both `STRIPE_INVOICE_SECRET_KEY` and
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`. Without them the section does not render.

**The restricted key needs more permissions than it used to.** On top of
Customers and Invoices write, it now needs:

- **SetupIntents** — write (to collect the card)
- **PaymentMethods** — read (to show brand and last four) and write (to detach)

If those are missing, holding a card fails with "Stripe rejected the invoicing
API key or its permissions". That is the error to expect, and it is the first
thing to check.

## Before it goes live

Not verified against Stripe — the keys are Vercel-"sensitive" and read back
empty. Test in **test mode** first:

1. Hold a card with `4242 4242 4242 4242`. Check the job shows "VISA ending
   4242" and the authorisation name and time.
2. Charge it. Check `invoice.paid` arrives, the job flips to paid, exactly one
   `Payment` row is written, and the review text goes out once.
3. Hold `4000 0000 0000 0341` — a card that saves fine and then fails when
   charged off-session. The crew should see "That card was declined", the job
   should stay unpaid, and a notification should be written.
4. Release a card and confirm it is detached in the Stripe dashboard, not just
   gone from the job.
