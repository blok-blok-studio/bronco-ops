# Sales tax

**Off by default, everywhere.** Nothing in this repo decides whether a job is
taxable — a person does, per job.

## How it works

Tax is applied to a Stripe invoice only when **both** are true:

1. `STRIPE_TAX_RATE_ID` is set in the environment, and
2. that individual job has `taxable = true`.

Either one missing means the customer is charged exactly the quoted amount.
`STRIPE_TAX_RATE_ID` being unset also hides the toggle in the crew UI, so it is
never a switch that appears to do something and doesn't.

## Why a fixed rate and not Stripe Tax

Stripe's `automatic_tax` bills **0.5% per transaction** and needs a full
address to be accurate. `Customer` stores `address` (line 1) and `city` only —
no state, no postal code. DFW sales tax varies by city and special district, so
without a postal code automatic calculation would be guesswork dressed up as
precision.

A fixed `TaxRate` is free, needs no new address fields, and is honest about
being one number that somebody chose.

If Bronco ever works across enough jurisdictions that one rate stops being
right, the upgrade path is: add `postalCode` to `Customer`, collect it on the
job form, then swap the `default_tax_rates[0]` parameter in
`createStripeInvoice` for `automatic_tax[enabled]=true`.

## Setting it up

1. Stripe Dashboard → **Product catalogue → Tax rates → Create tax rate**.
   Pick **Inclusive** or **Exclusive** deliberately — exclusive adds tax on top
   of the quoted price, inclusive treats the quote as already containing it.
2. Copy the id (`txr_…`).
3. `printf '%s' 'txr_…' | vercel env add STRIPE_TAX_RATE_ID production`
   Use `printf`, not `echo` — `echo` stores a trailing newline in the value.
4. Redeploy. Environment variables only bind on a new deployment.
5. The **Add sales tax to invoices** checkbox now appears on each job.

## Which jobs are taxable

**This is Colton's decision with his accountant, not a default this app should
pick.** Texas treats new construction differently from repair and remodelling,
and lump-sum contracts differently from separated ones, and labour differently
from materials. That is exactly why the flag is per job rather than a single
account-wide setting.

## Invoices already sent

An invoice keeps the tax treatment it was issued with. Toggling the flag
affects the *next* invoice, and the crew UI says so when one already exists.

The flag is part of the invoice idempotency key (`invoiceVersion`), so flipping
it and re-issuing genuinely produces a new invoice. Without that, Stripe would
return the original untaxed one from its idempotency cache and the change would
silently do nothing.
