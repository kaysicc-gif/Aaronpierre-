# Independent Aaron Pierre Fan Community

A responsive membership community site built with TanStack Start, React, Better Auth and a Postgres-compatible database.

## Accounts and sign-in

Real authentication is enabled in `.grok/app-env.json`. The supported methods in this workspace are:

- Email address and password (unique accounts are stored in the app database)
- Google
- X

Google and X use the preconfigured Grok authentication broker. Do not add other OAuth providers unless the broker explicitly supports them. Email password reset is not available until a mail delivery flow is implemented; members can change an email-account password from their signed-in Account page.

## Local development

Install the locked dependencies with `npm ci`, then run `npm run dev`. Use `npm run build` for a production build and `npm run test` for the repository test suite. The dev server runs on port 8080 through `scripts/with-app-env.mjs`; do not start Vite directly because the wrapper applies the app's auth flag.

## Server configuration

The platform supplies the database and Better Auth credentials for deployment. Configure payment and notification integrations separately when those services are intended to be live:

- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` for card checkout
- `RESEND_API_KEY` and `RESEND_FROM` for outbound email notices
- `BITCOIN_ADDRESS` only if the configured receiving address is being changed
- `ADMIN_BOOTSTRAP_SECRET` for the one-time first administrator setup; see [ADMIN_SETUP.md](./ADMIN_SETUP.md)

Never place server-only keys in `VITE_*` variables or commit them to this repository. Checkout must remain disabled or report unavailable until the corresponding provider credentials are configured.

## Important site disclosure

This is an independent fan community. It is not affiliated with, operated by, or endorsed by Aaron Pierre or his representatives. Membership does not promise personal contact, a meeting, or access to the actor. The supplied studio portrait is used as a community visual and is not represented as an official actor photograph.
