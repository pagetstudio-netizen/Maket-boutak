# TEKO API on Plesk

The API connects to Supabase PostgreSQL directly. The Expo app must call this API; it must never receive `SUPABASE_DATABASE_URL`.

## Environment

Set these values in the Plesk Node.js application environment:

- `SUPABASE_DATABASE_URL`: Supabase PostgreSQL pooler connection string.
- `CORS_ALLOWED_ORIGINS`: comma-separated exact app origins, including the current Replit preview origin while testing.
- `PORT`: provided by Plesk, if applicable.
- `SUPABASE_DB_CA_CERT`: optional PEM contents. If unset, the API uses `certs/supabase-root-ca-2021.crt`.
- `EXPO_ACCESS_TOKEN`: optional Expo Push service access token for server-side reminder delivery.

Do not set Replit's reserved `DATABASE_URL`; TEKO uses the distinct `SUPABASE_DATABASE_URL` name.
The API requires Node.js 22.13 or newer and HTTPS at the Plesk reverse proxy.
The Expo project must also have valid APNs/FCM credentials configured in EAS before native devices can receive remote push notifications.

## Start and migrate

From the API directory:

```sh
npm install
npm run migrate
npm start
```

For Plesk, set the Node.js application root to this `server` directory, the document root to its `public` subdirectory, and the startup file to `teko-api-server.js`. If deploying the full repository, the application root is `<repository>/server`; do not use the Expo repository root. Plesk supplies the listening `PORT`. The schema migration is additive and can be re-run; it does not drop application data.

The current additive migration is version 6. It adds certification subscription history, push-token storage and reminder records, separate administrator sessions and roles, the administrator notification inbox, and persistent TEKO reference counters with backfilled references. Run `npm run migrate` before starting the updated API code. It does not drop application data.

Add a Plesk scheduled task that runs this command once per day from the API application root:

```sh
npm run certification:reminders
```

The task sends persisted in-app notifications and Expo push reminders five and two days before expiry, then marks expired subscriptions and removes their certification badge. Push reminders remain pending until the seller has registered an iOS or Android device. The API server itself does not run this schedule.

## Administrator console

The React console is served by the separate Replit artifact at `/admin/`. Its browser calls the Replit API proxy; the proxy calls this Plesk API over HTTPS. Set `TEKO_PLESK_API_BASE_URL` on the Replit API service to the HTTPS origin only, for example `https://api.example.com` (no path, credentials, query, or fragment). The browser never receives the database URL or connects directly to PostgreSQL.

To create the first administrator, first register a separate TEKO account for the administrator. After deploying the v6 API and applying its migration, run this one-time command from the Plesk API application root:

```sh
npm run set-admin -- registered-email@example.com --confirm
```

This promotes that registered account to the initial `super_admin`. It does not create a password; sign in with the account's existing password. The command refuses to run after an administrator has already been created. Never expose it as a public API route or run it against production without an explicit operator decision.

Administrator roles are `super_admin`, `operations`, `finance`, `kyc_reviewer`, and `auditor`. Sessions are separate from seller/customer bearer sessions and expire after eight hours. The console only receives KYC files through an authenticated, no-store endpoint. Role enforcement remains on the Plesk API; hiding a button in the console is not authorization.

Payment and withdrawal review remain manual. Confirm an external payment or transfer before recording it, and enter the provider/operator reference. The API stores distinct TEKO references for commands, transactions, payments, and refunds. It does not connect to Mixx or Moov gateways or execute transfers.

## Current API routes

- `GET /health`
- `GET /v1/catalog`
- `POST /v1/auth/register`
- `POST /v1/auth/login`
- `POST /v1/auth/logout`
- `GET /v1/auth/me`
- `POST /v1/auth/password`
- `GET /v1/bootstrap`
- `PATCH /v1/me`
- `GET|POST /v1/shops`; `PATCH /v1/shops/:id`
- `GET|POST /v1/products`; `PATCH|DELETE /v1/products/:id`; `PATCH /v1/products/:id/visibility`
- `GET|POST /v1/products/:id/reviews`
- `GET /v1/cart`; `PUT|DELETE /v1/cart/:productId`
- `GET|POST /v1/orders`
- `POST /v1/orders/:id/status`
- `POST /v1/orders/:id/receipt`
- `POST /v1/admin/orders/:id/payment`
- `POST /v1/admin/auth/login`; `GET /v1/admin/auth/me`; `POST /v1/admin/auth/logout`
- `GET /v1/admin/dashboard`
- `GET /v1/admin/notifications`; `POST /v1/admin/notifications/:id/read`
- `GET /v1/admin/users`; `POST /v1/admin/users/:id/status`
- `GET /v1/admin/shops`; `POST /v1/admin/shops/:id/status`
- `GET /v1/admin/products`; `POST /v1/admin/products/:id/status`
- `GET /v1/admin/orders`
- `GET /v1/admin/finance`
- `GET /v1/admin/withdrawals`; `POST /v1/admin/withdrawals/:id/status`
- `GET /v1/admin/reports`; `POST /v1/admin/reports/:id/status`
- `GET /v1/admin/seller-kyc`; `POST /v1/admin/seller-kyc/:id/review`; `GET /v1/admin/seller-kyc/:id/files/:kind`
- `GET /v1/admin/certifications`; `POST /v1/admin/certifications/:id/confirm`
- `GET /v1/admin/audit`
- `POST /v1/admin/shops/:id/publish`
- `POST /v1/admin/products/:id/publish`
- `GET /v1/seller/withdrawal-accounts`; `POST /v1/seller/withdrawal-accounts`
- `GET|POST /v1/seller/withdrawals`
- `GET|POST /v1/seller/certification-subscriptions`
- `POST|DELETE /v1/me/push-token`
- `POST /v1/admin/withdrawals/:id/status`
- `GET|POST /v1/seller/codes`; `PATCH|DELETE /v1/seller/codes/:id`
- `POST /v1/admin/codes/:id/status`
- `GET|POST /v1/seller/ads`; `POST /v1/seller/ads/:id/stop`
- `POST /v1/admin/ads/:id/activate`
- `GET /v1/referrals`; `PATCH /v1/referrals/code`
- `POST /v1/referrals/convert`; `POST /v1/referrals/withdrawals`
- `GET|PUT /v1/me/settings`
- `GET|PUT|DELETE /v1/favorites/:productId`
- `GET|PUT|DELETE /v1/follows/:shopId`
- `GET /v1/notifications`; `POST /v1/notifications/:id/read`
- `POST /v1/reports`
- `POST /api/sessions`; `GET /api/sessions/:customerToken`
- `POST /api/courier/:courierToken/location|stop`

Authentication uses TEKO-owned password hashes and opaque bearer sessions. Google sign-in and password-recovery email delivery are not enabled until their providers are verified and configured. Public registration cannot create an Admin account.

Payment verification and refunds are recorded manually. No payment provider, webhook, or automatic payout is connected.

Certification subscriptions cost 5,000 F CFA per month. The client can create a persistent `pending_payment` record and view its history, but no payment is collected and the certification remains inactive until a payment is genuinely confirmed. The future verified payment callback must call `activateCertificationSubscription` from `teko-certification-subscriptions.js` inside a database transaction; that operation starts the paid month, updates the shop badge, and records an in-app notification and audit event. Do not expose an unverified activation route.
