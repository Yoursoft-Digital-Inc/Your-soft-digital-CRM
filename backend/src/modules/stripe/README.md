# Stripe Release Configuration

Payments are disabled by default. Deploying the code or migrations does not enable payment processing. No live provider calls or charges were made during implementation QA.

## Required Platform Configuration

- `STRIPE_PAYMENTS_ENABLED=true`: explicit opt-in, leave unset/false until provider verification is approved.
- `STRIPE_MODE=test` or `live`: must match the `sk_test_` / `sk_live_` secret prefix. Live mode also requires `NODE_ENV=production`.
- `STRIPE_SECRET_KEY`: platform Stripe secret; never supplied by a tenant or browser.
- `STRIPE_WEBHOOK_SECRET`: signing secret for the platform-account event destination.
- `FRONTEND_URL`: one fixed HTTPS origin, with no path/query/credentials. Test mode also permits HTTP localhost/127.0.0.1/[::1]. This is configuration, not request input.
- `STRIPE_PORTAL_CONFIGURATION_ID`: explicit `bpc_...` billing portal configuration. Restrict its catalog to the six prices below. Enable payment-method management and cancellation. Keep plan changes disabled until a separately verified scheduled-change/proration flow is approved: this implementation accepts only complete catalog-period invoices, not prorated/discounted invoices.

Required subscription price IDs (recurring CAD, quantity one, licensed usage, interval count one, no discounts/automatic tax):

| Environment Variable | Amount | Interval |
| --- | ---: | --- |
| `STRIPE_PRICE_STARTER_MONTHLY` | CAD 149.00 | month |
| `STRIPE_PRICE_PROFESSIONAL_MONTHLY` | CAD 249.00 | month |
| `STRIPE_PRICE_ENTERPRISE_MONTHLY` | CAD 399.00 | month |
| `STRIPE_PRICE_STARTER_YEARLY` | CAD 1609.00 | year |
| `STRIPE_PRICE_PROFESSIONAL_YEARLY` | CAD 2689.00 | year |
| `STRIPE_PRICE_ENTERPRISE_YEARLY` | CAD 4309.00 | year |

Price ID, active flag, mode, currency, amount and interval are validated against Stripe before checkout. Wallet top-ups are CAD 20.00 through 5000.00 with at most two decimal places. Customer invoice amounts/currency come from the locked server-side invoice, not the browser. JPY is deliberately unsupported by the two-decimal invoice checkout implementation.

## Connect Configuration

- `STRIPE_CONNECT_CLIENT_ID`: Standard Connect OAuth `ca_...` client ID for the selected mode.
- `STRIPE_CONNECT_WEBHOOK_SECRET`: separate signing secret for events on connected accounts.
- Register the exact OAuth redirect `FRONTEND_URL/workspace/integrations/stripe` in Stripe.
- Tenants authorize through Stripe OAuth. No pasted tenant secret keys are accepted or stored. State is user/tenant/mode-bound, expires after ten minutes and is consumed once.
- Invoice Checkout uses the persisted connected account via the Stripe account request option. It does not specify a destination transfer or an application fee. Invoice proceeds belong to that tenant's Stripe account; ZODO subscription/wallet proceeds belong to the platform account.

## Webhooks

Both Stripe event destinations POST to `https://<backend-host>/api/v1/webhooks/stripe`. Configure distinct platform and connected-account signing secrets. The raw-body router is mounted before JSON parsing. The installed SDK is pinned to `stripe@23.0.0`, whose API version is `2026-09-30.endive`; select the matching snapshot event version. Checkout create uses this version's `allowed_payment_method_types: ['card']`.

Platform-account destination events:

- `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`
- `invoice.paid`, `invoice.payment_failed`
- `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`
- `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated`

Connected-account destination events:

- The same four `checkout.session.*` events above
- The same `charge.refunded` and `charge.dispute.*` events above
- `account.updated`, `account.application.deauthorized`

Platform events must not have an `account` scope; connected events must have one and match the persisted checkout account. Live/test mode and tenant/customer metadata are also checked. Unknown unowned objects are acknowledged without financial changes. Failed verification returns 400; transient settlement failure returns 503 and rolls back the event claim so Stripe can retry. Keep failed deliveries monitored and replay from Stripe after resolving the cause.

## Persistence And Reconciliation

Apply additive migration `20261006010000_stripe_hosted_payments` and run `prisma generate` before the backend rebuild. Existing wallet-default and quote-field migrations remain required. No historical migration was modified. The local synthetic QA database was not baselined; only this migration's SQL was applied there with a loopback/database guard. The parent separately verified full `migrate deploy` on its restored rehearsal database.

Checkout requests require `Idempotency-Key`. Database request hashes, Stripe idempotency keys and advisory locks prevent duplicate sessions/settlement. Reusing a key for different input returns 409. Matching unresolved checkouts are reused across UI keys for invoices, wallet amounts and subscription selections, so losing a browser retry key does not create a second payable session. A conflicting unresolved request returns 409 with the existing local checkout ID for authenticated lookup/operator review. Local clock expiry does not unlock an invoice: Stripe must confirm unpaid expiry. Status refresh suppresses complete/expired URLs but never grants credit. EXPIRED is a terminal replay; the frontend clears its retry key and the next user action can create a fresh checkout. Stale ambiguous provider creations older than 23 hours require reconciliation rather than retrying after Stripe's idempotency retention window.

Invoice money/status/client edits, deletion, and manual payment corrections are blocked while a link is unresolved, disputed or requires reconciliation. Those states also block replacement payable links and Connect disconnect. Provider-created InvoicePayment rows cannot be edited/deleted manually; a paid invoice cannot change currency. Wallet reconciliation holds block new spending even if a positive balance remains. A settled refund can still be covered by a new top-up, but an operator must resolve the original hold before further spending. The SMTP completion path only stamps delivery and changes DRAFT to SENT under the invoice lock; it cannot overwrite paid states.

Wallet/invoice completion verifies the captured charge and payment intent in the correct account. A browser success query does not prove payment. Subscription access changes only after one verified, fully paid catalog invoice; renewal invoices are deduplicated separately. Canonical subscription state handles reordered payment/failure/cancellation events. Cancellation at period end retains the already-paid period; immediate cancellation or payment failure revokes premium access to the existing basic fallback. Legacy direct wallet funding and local plan activation/reactivation remain closed. Provider-linked cancellation requires the hosted portal.

Refunds reverse the canonical cumulative refunded amount. Actual disputes hold only verified disputed exposure, combined with refunds and capped at the original payment; won disputes restore only that held amount. Inquiry (`warning_*`) statuses do not debit money. Invalid amounts or edited/missing local records are marked for reconciliation. Spent wallet credits can yield a negative wallet balance after refund/dispute, preventing further spending. Dispute/provider fees are not customer invoice principal and are not added to invoice balances.

Reconciliation states are not automatic refunds. Operations must review `StripeCheckout.reconciliationReason`, `StripeSubscription.reconciliationReason`, negative wallets and failed webhook deliveries. There is no outbound refund API or automatic-charge endpoint. Subscription renewal charges occur only under the customer-authorized Stripe subscription agreement. Portal proration, credits, coupons, taxes, multiple invoice payments, or unusual invoices fail closed for entitlement activation and require review. Subscription refund/dispute entitlement automation is not implemented; handle such cases in Stripe with subscription cancellation and reconciliation.

## Return Routes And QA Limits

- Invoice payer: public `/payment-result?checkout=returned|cancelled&checkoutId=<local-id>`. It displays pending confirmation, not a paid assertion.
- Wallet: `/roof-estimator`; subscription/portal: `/settings/billing`.
- Authenticated tenant-scoped `GET /api/v1/stripe/checkouts/:checkoutId` returns authoritative local settlement state with safe provider expiry refresh; it is not a public payment receipt.
- Run `node tests/run-stripe-local-qa.cjs --local-qa` against the named local synthetic database. The runner clears credentials, disables dotenv, blocks remote sockets/TLS/child processes, mocks Stripe and cleans its synthetic rows. These tests prove local transactions, locks and mocked provider contracts, not real Stripe account configuration, OAuth, checkout/card acceptance, payout routing, webhook delivery, portal settings or SMTP deliverability.
- Before enabling live mode, separately approve and execute a Stripe test-mode hosted checkout/OAuth/webhook/portal/refund exercise with controlled test credentials and verify direct-charge account ownership. Then validate the live catalog, Connect readiness, callback URLs, signing secrets and event delivery using the release operator's approved process. Missing production keys currently make both payment paths unavailable, not successful.

Primary references: [Stripe webhooks](https://docs.stripe.com/webhooks), [idempotency](https://docs.stripe.com/api/idempotent_requests), [subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks), [Standard OAuth](https://docs.stripe.com/connect/oauth-standard-accounts), [dispute lifecycle](https://docs.stripe.com/disputes/how-disputes-work).
