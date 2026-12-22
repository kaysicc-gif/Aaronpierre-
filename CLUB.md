# Aaron Pierre Fan Club

Membership desk for four paid tiers. Payments do not activate a membership until Bitcoin or Stripe verifies them.

## Prices

- Bronze $50
- Silver $140
- Gold VIP $270
- Platinum Elite $300

Each purchase is 12 months at the listed price.

## Bitcoin

The deposit address from the supplied wallet screen is `bc1qep92vgm5rlw3a4cczhupl79c8fjhxedxyv99mu` (mainnet). Override with server env `BITCOIN_ADDRESS` if it changes. Invoices use a live BTC/USD quote from mempool.space plus a unique satoshi amount. The member submits a transaction id. The server checks destination, exact amount, that the transaction does not predate the invoice, and at least one confirmation. The same transaction cannot be reused.

## Card

Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` on the server. Checkout is Stripe-hosted. The webhook is `POST /api/stripe/webhook`. Without those keys, card checkout refuses and does not pretend to succeed.

## Apple Gift Card

Not accepted. Apple does not offer a third-party redemption API. The checkout records a rejected attempt and never asks for or stores a code.

## Mail

In-app notices always save. Email sends only when `RESEND_API_KEY` and `RESEND_FROM` are set. Password-reset email cannot be added without changing the frozen sign-in server, so recovery points members to Google, X, or a signed-in password change.

## Administrator

The first signed-in member can claim the desk and set a passphrase. Later changes require that passphrase in addition to the signed-in account. Confirming a Platinum meeting requires a written note and does not book anyone by itself. Recording a Bitcoin refund does not move coins.

## Database

Schema is `migrations/0001_auth.sql` and `migrations/0002_club.sql`. Preview uses embedded Postgres. Production uses the platform database when the app is published.
