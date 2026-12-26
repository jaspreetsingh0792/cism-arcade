# Payment readiness checklist (exam pass)

Payments are **off**. The connection for either Paddle or Stripe is built and tested with stand-ins, but no provider account, key or price exists yet and nothing has been run against a real sandbox. The numbered list is what must be true before the exam pass takes real money. Every item needs the owner's decision or sign-off.

## What is built (items 6–11, 13 and 16)

- `supabase/migrations/019_payments.sql`: orders, processed event ids, and the functions that give or take back access. **Not applied to production yet.**
- `supabase/functions/checkout` and `supabase/functions/payment-webhook`, sharing `_shared/payments.js`. **Not deployed yet.**
- `js/checkout.js` and the pass page. Off while `passExams` in `js/config.js` is empty.
- A pass is given only by a signed webhook. The price comes from server settings and is checked again after a Paddle payment. A full refund or a dispute takes back the unused time; a won dispute returns it. Partial refunds keep the pass.
- A second purchase of the same exam adds six months to the current end date.

## Switching on, once a provider is chosen

Do all of this in the provider's sandbox first, then again with live keys. The owner enters the keys; agents never handle them.

1. Apply `019_payments.sql` in the Supabase SQL editor.
2. In the provider dashboard, create six one-time prices: pro and entry, in USD, INR and EUR.
3. Paddle only: get the domain approved, set the default payment link to `https://securitycertprep.com/`, and confirm that `currency_code` with these prices charges the intended currency.
4. Set the Edge Function secrets listed at the top of `_shared/payments.js`: `PAYMENT_PROVIDER`, `PASS_EXAMS` (one exam first), `PASS_PRICE_IDS`, and that provider's API key and webhook secret.
5. Deploy: `supabase functions deploy checkout payment-webhook --project-ref azwjvvshyammvxoumamq`.
6. Point a webhook at `https://azwjvvshyammvxoumamq.supabase.co/functions/v1/payment-webhook` with these events:
   - Paddle: `transaction.completed`, `adjustment.created`, `adjustment.updated`
   - Stripe: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated`
7. In `js/config.js`, set `passExams` to the same exam. For Paddle also set `paddleToken`, and `paddleSandbox: true` only on a test copy.
8. Buy, refund and dispute in the sandbox. Check `pass_orders`, `payment_events` and `entitlements` each time.

To stop sales: empty `passExams`, then clear `PAYMENT_PROVIDER`. Keep the webhook and its secret, so refunds still work.

Orders with status `review` were paid but gave no pass (changed price or deleted account). Handle them by hand:
`select * from public.pass_orders where status = 'review';`

Stripe does not calculate VAT here. If Stripe is chosen, settle tax (item 3) before launch. The checkbox about the 14-day right to cancel must be replaced: the pass is probably a digital service, where that right can't be waived this way (CJEU C-234/25). Plan a 14-day refund and an online cancel function.

## Before taking real money

1. **Seller identity.** Decide who legally sells the pass and receives payouts. Publish their legal name, address and contact details on the site.
2. **Policies.** Write terms of sale, an updated privacy policy (payments, provider, retention), and refund and cancellation terms, including the EU 14-day withdrawal right for digital content and the customer's explicit consent to waive it on immediate access. Have them reviewed.
3. **Tax.** Decide between a merchant of record (for example Paddle or Lemon Squeezy) and selling directly (for example Stripe). Confirm VAT/GST/sales-tax duties for EU (OSS), UK, India and US customers. Aim for tax-inclusive advertised prices in all three currencies; confirm with the provider that this is feasible before promising it on the site (today only the EUR price says it includes VAT).
4. **Provider.** Choose the payment provider. Fixed INR prices favour Paddle or Stripe. Check that it supports one-time payments in USD, INR and EUR.
5. **Prices and length.** Not decided (a monthly pass is likely; the earlier six-month prices were withdrawn on 26 December 2026). Before selling, show the price and length on the pass page and make migration 019 grant that length: it still gives six months. A renewing subscription also needs renewal and cancellation handling, which is not built. Then create a provider price ID per tier (pro, entry) and currency (USD, INR, EUR).
6. **Checkout creation.** An authenticated user starts checkout through a trusted backend (for example a Supabase Edge Function), never with a price or exam taken from the browser alone.
7. **Server-side validation.** The backend maps (exam, currency) to the price ID itself and checks the exam id against the registry.
8. **Webhook signatures.** Verify every provider webhook signature and reject unsigned or stale events.
9. **Idempotency.** Handle each provider event id exactly once.
10. **Records.** Store payment history and raw event history separately from `entitlements`.
11. **Entitlements.** Create, or extend from the later of now and the current expiry, a row of the decided length per paid exam via service_role. Decide how a second purchase of the same exam extends it.
12. **Refunds and disputes.** Define what happens to access on a refund, dispute or chargeback, and implement it.
13. **Event ordering.** Handle delayed, duplicated and out-of-order events (for example a refund arriving before completion).
14. **Expiry.** Confirm `expires_at` handling and whether to remind people before expiry (no automatic renewal).
15. **Receipts.** Decide who sends them (the provider or us) and what they include (tax lines where required).
16. **After purchase.** Show a confirmation, then refresh entitlements (the app already has `loadEntitlements()` and a **Refresh pass status** button) without a sign-out.
17. **Support.** Set up reconciliation between provider payouts and entitlements, a support address, and a manual grant/revoke runbook.
18. **Testing.** Test end to end in the provider's sandbox on a staging copy, then run a controlled launch: one exam first, and verify the first real purchases by hand.

Also before launch:
- Put the waitlist retention deletions on a schedule (30 days after each launch notification, or 12 months after joining; see `docs/PROGRESS.md`).
- Email the waitlist only for the launch notification promised on the privacy page.
- Check the free-vs-paid wording on `#/pass` and the landing page against what is actually sold.
