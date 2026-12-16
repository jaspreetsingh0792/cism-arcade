# Payment readiness checklist (exam pass)

Payments are **off** and no payment provider is integrated. This lists what must be true before the exam pass takes real money. It is a requirements list, not an implementation. Every item needs the owner's decision or sign-off.

1. **Seller identity.** Decide who legally sells the pass and receives payouts. Publish their legal name, address and contact details on the site.
2. **Policies.** Write terms of sale, an updated privacy policy (payments, provider, retention), and refund and cancellation terms, including the EU 14-day withdrawal right for digital content and the customer's explicit consent to waive it on immediate access. Have them reviewed.
3. **Tax.** Decide between a merchant of record (for example Paddle or Lemon Squeezy) and selling directly (for example Stripe). Confirm VAT/GST/sales-tax duties for EU (OSS), UK, India and US customers. Aim for tax-inclusive advertised prices in all three currencies; confirm with the provider that this is feasible before promising it on the site (today only the EUR price says it includes VAT).
4. **Provider.** Choose the payment provider. Fixed INR prices favour Paddle or Stripe. Check that it supports one-time payments in USD, INR and EUR.
5. **Prices.** Create six provider price IDs, for two tiers (pro, entry) × three currencies (USD, INR, EUR), matching `PASS_PRICES` in `js/premium.js`.
6. **Checkout creation.** An authenticated user starts checkout through a trusted backend (for example a Supabase Edge Function), never with a price or exam taken from the browser alone.
7. **Server-side validation.** The backend maps (exam, currency) to the price ID itself and checks the exam id against the registry.
8. **Webhook signatures.** Verify every provider webhook signature and reject unsigned or stale events.
9. **Idempotency.** Handle each provider event id exactly once.
10. **Records.** Store payment history and raw event history separately from `entitlements`.
11. **Entitlements.** Create, or extend from the later of now and the current expiry, a 6-calendar-month row per paid exam via service_role. Decide how a second purchase of the same exam extends it.
12. **Refunds and disputes.** Define what happens to access on a refund, dispute or chargeback, and implement it.
13. **Event ordering.** Handle delayed, duplicated and out-of-order events (for example a refund arriving before completion).
14. **Expiry.** Confirm `expires_at` handling and whether to remind people before expiry (no automatic renewal).
15. **Receipts.** Decide who sends them (the provider or us) and what they include (tax lines where required).
16. **After purchase.** Show a confirmation, then refresh entitlements (the app already has `loadEntitlements()` and a **Refresh pass status** button) without a sign-out.
17. **Support.** Set up reconciliation between provider payouts and entitlements, a support address, and a manual grant/revoke runbook.
18. **Testing.** Test end to end in the provider's sandbox on a staging copy, then run a controlled launch: one exam first, and verify the first real purchases by hand.

Also before launch:
- Apply migration 012 (see `docs/PROGRESS.md`), after its preflight.
- Put the waitlist retention deletions on a schedule (30 days after each launch notification, or 12 months after joining; see `docs/PROGRESS.md`).
- Email the waitlist only for the launch notification promised on the privacy page.
- Check the free-vs-paid wording on `#/pass` and the landing page against what is actually sold.
