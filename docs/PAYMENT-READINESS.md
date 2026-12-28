# Payment readiness checklist (exam pass)

Payments are **off**. The connection for either Paddle or Stripe is built and tested with stand-ins, but no provider account or key exists yet and nothing has been run against a real sandbox. The numbered list is what must be true before the exam pass takes real money. Every item needs the owner's decision or sign-off.

## What is built (items 6–13, 16 and parts of 15 and 17)

A **monthly subscription per exam that renews until cancelled** (owner's decision, 26 December 2026), with a full refund in the first 14 days.

- `supabase/migrations/019_pass_subscriptions.sql`: subscriptions, payments, and the functions that give or end access. **Not applied to production yet.**
- `supabase/functions/checkout`, `manage-pass` and `payment-webhook`, sharing `_shared/payments.js`. **Not deployed yet.**
- `js/checkout.js` and the pass page. Off while `passExams` in `js/config.js` is empty.
- On every signed event the server reads the subscription from the provider and stores that, so late or repeated events do no harm. The price is checked again after payment.
- **Cancel renewal** keeps the paid month. **Cancel and refund** (14 days) refunds, stops access now and emails a confirmation. Both keep working after sales stop.
- A failed renewal gives 3 days of access while the provider retries. A full refund or dispute of the latest payment ends the subscription.
- An account with a live subscription can't be deleted: end the subscription at the provider first.

## Switching on, once a provider is chosen

Do all of this in the provider's sandbox first, then again with live keys. The owner enters the keys; agents never handle them.

1. Publish `terms.html` and `refunds.html`, and update `privacy.html`, from the reviewed drafts.
2. Apply `019_pass_subscriptions.sql` in the Supabase SQL editor.
3. In the provider dashboard, create monthly recurring prices, tax included: pro and entry, in USD, INR and EUR.
4. Paddle only: get the domain approved, set the default payment link to `https://securitycertprep.com/`, and confirm that `currency_code` with these prices charges the intended currency.
5. Set the Edge Function secrets listed at the top of `_shared/payments.js`. Start with one exam in `PASS_EXAMS`.
6. Deploy: `supabase functions deploy checkout manage-pass payment-webhook --project-ref azwjvvshyammvxoumamq`.
7. Point a webhook at `https://azwjvvshyammvxoumamq.supabase.co/functions/v1/payment-webhook` with these events:
   - Paddle: `transaction.completed`, `subscription.created`, `subscription.updated`, `subscription.canceled`, `adjustment.created`, `adjustment.updated`
   - Stripe (API version `2026-12-16.endive`): `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `charge.dispute.funds_withdrawn`
8. In `js/config.js`, set `passExams`, `passPrices` and `passBilling: true`. For Paddle also set `paddleToken`, and `paddleSandbox: true` only on a test copy.
9. In the sandbox: buy, renew, fail a renewal, cancel, withdraw, refund and dispute. Check `pass_subscriptions`, `pass_payments` and `entitlements` each time.

To stop sales: empty `passExams`, then clear `PAYMENT_PROVIDER`. Keep `passBilling`, the webhook and the provider keys, so renewals, cancelling and refunds still work.

Subscriptions with status `review` were paid but give no access (changed price, deleted account, or a second subscription). An email goes to hello@. Refund and cancel them at the provider:
`select * from public.pass_subscriptions where status = 'review';`

Stripe does not calculate VAT here. If Stripe is chosen, settle tax (item 3) before launch.

## Before taking real money

1. **Seller identity.** Decide who legally sells the pass and receives payouts. Publish their legal name, address and contact details on the site.
2. **Policies.** Write terms of sale, an updated privacy policy (payments, provider, retention), and refund and cancellation terms, including the EU 14-day withdrawal right for digital content and the customer's explicit consent to waive it on immediate access. Have them reviewed.
3. **Tax.** Decide between a merchant of record (for example Paddle or Lemon Squeezy) and selling directly (for example Stripe). Confirm VAT/GST/sales-tax duties for EU (OSS), UK, India and US customers. Aim for tax-inclusive advertised prices in all three currencies; confirm with the provider that this is feasible before promising it on the site (today only the EUR price says it includes VAT).
4. **Provider.** Choose the payment provider. Fixed INR prices favour Paddle or Stripe. Check that it supports monthly renewals in USD, INR and EUR; Indian cards have extra rules for recurring charges.
5. **Prices.** €4.99 per month including VAT, the same for every exam (owner, 28 December 2026). USD and INR prices are not decided.
6. **Checkout creation.** An authenticated user starts checkout through a trusted backend (for example a Supabase Edge Function), never with a price or exam taken from the browser alone.
7. **Server-side validation.** The backend maps (exam, currency) to the price ID itself and checks the exam id against the registry.
8. **Webhook signatures.** Verify every provider webhook signature and reject unsigned or stale events.
9. **Idempotency.** Handle each provider event id exactly once.
10. **Records.** Store payment history and raw event history separately from `entitlements`.
11. **Entitlements.** Access follows the subscription's paid period, per exam.
12. **Refunds and disputes.** Define what happens to access on a refund, dispute or chargeback, and implement it.
13. **Event ordering.** Handle delayed, duplicated and out-of-order events (for example a refund arriving before completion).
14. **Price changes.** Email subscribers at least 30 days before a new price applies (draft terms, clause 4).
15. **Receipts.** Decide who sends them (the provider or us) and what they include (tax lines where required).
16. **After purchase.** Show a confirmation, then refresh entitlements (the app already has `loadEntitlements()` and a **Refresh pass status** button) without a sign-out.
17. **Support.** Set up reconciliation between provider payouts and entitlements, a support address, and a manual grant/revoke runbook.
18. **Testing.** Test end to end in the provider's sandbox on a staging copy, then run a controlled launch: one exam first, and verify the first real purchases by hand.

Also before launch:
- Put the waitlist retention deletions on a schedule (30 days after each launch notification, or 12 months after joining; see `docs/PROGRESS.md`).
- Email the waitlist only for the launch notification promised on the privacy page.
- Check the free-vs-paid wording on `#/pass` and the landing page against what is actually sold.
