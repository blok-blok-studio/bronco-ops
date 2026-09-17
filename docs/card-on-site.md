# Taking a card on site

Colton asked for this on the 16 Sep call: techs were leaving jobs without the
money because "I'll pay you later" was easy to say. The tech now taps **Take a
card now**, hands the phone over, and the customer pays before anyone leaves.

## What it actually does

It pays the job's **existing Stripe invoice**, not a new charge. Finalizing an
invoice makes Stripe attach a PaymentIntent to it; expanding
`confirmation_secret` gives that intent's client secret, and the Payment
Element confirms it.

That choice is the whole design:

- `invoice.paid` stays the single source of truth for a sale. Nothing new
  marks a job paid.
- The amount, the deposit-versus-final logic, sales tax and the
  `invoiceVersion` idempotency key are untouched.
- `Payment.stripeId` is unique, so a customer who pays the texted link *and*
  the in-person form cannot be billed or recorded twice.

A standalone PaymentIntent would have bypassed all of that.

## Why the card number is not our problem

The customer types into an iframe served by Stripe. The number goes from their
browser to Stripe directly and never reaches a Bronco server, a Bronco log or
this database. That keeps Bronco on the same PCI footing it already had (SAQ A)
rather than the ~300-control regime that applies to anyone who touches raw card
data.

Two rules follow, and they are not optional:

1. **Stripe.js is loaded from `js.stripe.com`.** Never bundle it, never
   self-host a copy. `loadStripe` from `@stripe/stripe-js` does this correctly.
2. **Nobody writes a card number down**, into a job note, a text thread or a
   photo. There is no field for it and there must not be one.

These are card-not-present transactions: the rate is the online rate and the
dispute liability stays with Bronco. A Stripe Terminal reader is the only way
to change that, and it needs hardware per truck. Tap to Pay on iPhone is not
available here — Stripe ships it only in the native iOS and React Native SDKs,
and Bronco Ops is a web app.

## Turning it on

Set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` to the publishable key from the same
Stripe account **and the same mode** as `STRIPE_INVOICE_SECRET_KEY`. A live
secret with a test publishable key (or the reverse) fails at confirm time with
a mismatched-client-secret error.

Store it encrypted, not Vercel "sensitive". Publishable keys are meant to be
public — marking it sensitive only means nobody can ever read it back to check
which mode it is.

Without the key, `cardCollectionConfigured()` is false, `readState` reports
`cardLive: false`, and the button does not render. Nothing else changes.

## Before it goes live

**Test in Stripe test mode first.** Production is in live mode, so a "test"
against the production key is a real charge on a real card.

1. Point a preview deployment at `sk_test_…` / `pk_test_…`.
2. Open a job with a pending invoice, tap **Take a card now**, pay with
   `4242 4242 4242 4242`, any future expiry, any CVC.
3. Check, in order: the card form renders at all (if the box is empty, read the
   **console** — a CSP miss fails silently), the sheet closes, the
   `invoice.paid` webhook arrives, the job flips to paid, exactly one `Payment`
   row exists, and the review-request text goes out once.
4. Repeat on a job whose customer has **no email address**. Hosted invoices
   need an email because Stripe emails them; this path sends nothing, so it
   passes `requireEmail: false`. If Stripe still objects, its own error is
   shown to the tech rather than being swallowed.

## The CSP

The card form needs all of these in `next.config.mjs`, and missing any one of
them shows up as an empty box rather than an error on the page:

- `script-src`: `https://js.stripe.com https://*.js.stripe.com`
- `frame-src`: `https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com`
- `connect-src`: `https://api.stripe.com`
