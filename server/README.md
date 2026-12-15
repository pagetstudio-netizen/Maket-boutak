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

The schema migration creates certification subscription history, push-token storage, and reminder records. Version 6 adds persistent, unique TEKO-CMD, TEKO-TXN, TEKO-PAY, and TEKO-REF references; it backfills existing order and certification-payment references without changing internal order IDs. Run `npm run migrate` before starting the updated API code so the new fields and reference counters exist.

Add a Plesk scheduled task that runs this command once per day from the API application root:

```sh
npm run certification:reminders
```

The task sends persisted in-app notifications and Expo push reminders five and two days before expiry, then marks expired subscriptions and removes their certification badge. Push reminders remain pending until the seller has registered an iOS or Android device. The API server itself does not run this schedule.

Create an Admin account by first registering a normal TEKO account, then running the following command from the server console:

```sh
npm run set-admin -- registered-email@example.com --confirm
```

This is a one-time operator action. Never expose it as a public API route.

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

Payment verification and refunds are recorded manually. No payment provider or automatic payout is connected.

Certification subscriptions cost 5,000 F CFA per month. The client can create a persistent `pending_payment` record and view its history, but no payment is collected and the certification remains inactive until a payment is genuinely confirmed. The future verified payment callback must call `activateCertificationSubscription` from `teko-certification-subscriptions.js` inside a database transaction; that operation starts the paid month, updates the shop badge, and records an in-app notification and audit event. Do not expose an unverified activation route.
