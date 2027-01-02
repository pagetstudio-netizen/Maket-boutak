# TEKO API on Plesk

The API connects to Supabase PostgreSQL directly. The Expo app must call this API; it must never receive `SUPABASE_DATABASE_URL`.

## Environment

Set these values in the Plesk Node.js application environment:

- `SUPABASE_DATABASE_URL`: Supabase PostgreSQL pooler connection string.
- `CORS_ALLOWED_ORIGINS`: comma-separated exact browser app origins, including the current Replit preview origin while testing. Native mobile requests do not need a browser origin; the admin console uses the same-origin proxy.
- `GOOGLE_OAUTH_CLIENT_IDS`: optional comma-separated Google iOS and Android client IDs. The TEKO IDs are built in by default; override only when replacing those OAuth clients.
- `PORT`: provided by Plesk, if applicable.
- `TRUSTED_PROXY_IPS`: optional comma-separated IPs of the reverse-proxy peers that connect to Node.js. Only add proxy addresses you control; trusted forwarding headers include the client IP and country.
- `SUPABASE_DB_CA_CERT`: optional PEM contents. If unset, the API uses `certs/supabase-root-ca-2021.crt`.
- `MEDIA_STORAGE_DIR`: optional absolute path for public product images. It must resolve inside the API document root's `media` directory; the default is `public/media`.
- `MEDIA_PUBLIC_BASE_URL`: optional HTTPS origin used in product image URLs; defaults to `https://api.pagetstudio-back.top`.
- `MEDIA_STORAGE_PROVIDER`: `local` (default) or `r2` for new public product, shop, banner, update and icon images.
- `KYC_STORAGE_PROVIDER`: `local` (default) or `r2` for new private KYC uploads.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, and `R2_KYC_BUCKET`: R2 S3-compatible API settings, only in the Plesk Node.js environment. Use a token limited to object read/write on the two TEKO buckets.
- `R2_PUBLIC_BASE_URL`: HTTPS custom domain connected to the public R2 bucket, with no path. Do not use the public `r2.dev` development URL. The KYC bucket must not have a public domain.
- `RESPONSABLE_PANEL_URL`: HTTPS URL for the administrator panel on its Plesk subdomain, including its private path. This value must also be added to the Plesk Node.js environment; Replit Secrets are not shared with Plesk.
- `RESPONSABLE_EMAIL` and `RESPONSABLE_PASSWORD`: server-only credentials allowed to sign in through the private panel route. Add them to the Plesk Node.js environment without putting them in files.
- `CF_TURNSTILE_SITE_KEY` and `CF_TURNSTILE_SECRET_KEY`: Cloudflare Turnstile keys used by the private administrator login and referral-wallet balance adjustments. Set both in the Plesk Node.js environment. The site key is returned to the panel; the secret stays on the API server. If both are absent, Turnstile remains disabled; if only one is set, the affected flow fails closed with a configuration error.
- `TEKO_BACKGROUND_JOBS_ENABLED`: leave unset or set to `1` on the main API process. Set to `0` on an additional panel-only Node.js process to prevent duplicate cleanup and Telegram dispatch workers.
- `EXPO_ACCESS_TOKEN`: optional Expo Push service access token for server-side push and reminder delivery when Expo Push Security is enabled.
- `TELEGRAM_BOT_TOKEN`: Telegram bot token; secret, kept only in Plesk.
- `TELEGRAM_ADMIN_CHAT_ID`: the configured administrator group's chat ID.
- `TELEGRAM_WEBHOOK_SECRET`: random webhook secret; secret, kept only in Plesk.
- `TELEGRAM_WEBHOOK_URL`: HTTPS API origin, such as `https://api.pagetstudio-back.top`.

Do not set Replit's reserved `DATABASE_URL`; TEKO uses the distinct `SUPABASE_DATABASE_URL` name.
The API requires Node.js 22.13 or newer and HTTPS at the Plesk reverse proxy.
The Expo project must also have valid APNs/FCM credentials configured in EAS before native devices can receive remote push notifications.
API responses enable HSTS and remove the application `X-Powered-By` header. Passenger and nginx can still add their own `X-Powered-By` or `Server` fingerprints after the Node response; remove those at the Plesk/reverse-proxy layer, since application code cannot reliably override headers injected upstream.

### Native push delivery

Administrator broadcasts are stored as in-app notifications and then sent to registered Expo push tokens by the Plesk API process. “Mise en file d’attente” means the API accepted the work; the administrator console must then poll the broadcast status to show eligible accounts, registered devices, Expo-accepted tickets, and rejected tickets. Expo accepting a ticket is not proof that APNs/FCM delivered it to the phone.

Each recipient must grant the TEKO notification permission and open/sign in to the native app at least once so TEKO can register that device’s Expo push token. If permission was previously denied, enable it in TEKO’s notification settings and the phone’s system settings, then reopen the app.

Configure valid Android FCM and iOS APNs credentials for the existing Expo project in Expo/EAS credentials. These provider credentials are separate from `EXPO_TOKEN`; Replit Secrets are not copied to Plesk. `EXPO_ACCESS_TOKEN` is only needed on Plesk if Expo Push Security is enabled for the project. `TEKO_BACKGROUND_JOBS_ENABLED=0` disables the scheduled cleanup and Telegram loops on a panel-only process; it does not disable administrator push broadcasts.

### Domain setup

The production API origin is `https://api.pagetstudio-back.top`. The administration console is served by the same Plesk Node.js application at `https://back.pagetstudio-back.top`, but only beneath the existing private path configured in `RESPONSABLE_PANEL_URL`.

The administrator panel and its `/v1/admin/` API routes are restricted to requests with Cloudflare's trusted `CF-IPCountry: TG` country header. The gate fails closed if the country is missing or untrusted and returns a generic not-found/error response; marketplace client and seller routes remain available. Keep the Plesk origin behind the configured proxy, ensure Cloudflare overwrites `CF-IPCountry`, and add only the actual proxy peer addresses to `TRUSTED_PROXY_IPS`. A missing or spoofable country header can respectively lock the administrator out or defeat the geographic restriction.

In Plesk, point both DNS names to the existing API application, map both hosts to the same application root and `public` document root, and issue a valid HTTPS certificate covering both names. Set `MEDIA_PUBLIC_BASE_URL` to `https://api.pagetstudio-back.top`. Update `TELEGRAM_WEBHOOK_URL` and any existing provider callback URL only if they currently use the former API hostname.

Product records may already contain media URLs made with the previous API hostname. The app does not rewrite stored URLs or database records during this domain change; keep the previous hostname serving the same media until those existing links have been migrated through an approved process.

Keep the current private path unchanged: update only the origin in the existing `RESPONSABLE_PANEL_URL` value, preserving its path, in the Plesk Node.js environment and the Replit secret used by the development admin proxy. Do not put that value in source files. The root of `back.pagetstudio-back.top` and every path outside the configured private path must continue to return 404.

Set the Replit API service's `TEKO_PLESK_API_BASE_URL` to `https://api.pagetstudio-back.top`. The mobile configuration defaults to this same API origin; if `EXPO_PUBLIC_API_BASE_URL` is explicitly set in the build environment, update it there as well. Keep `CORS_ALLOWED_ORIGINS` limited to exact browser origins that genuinely call the API. The private panel origin is checked against `RESPONSABLE_PANEL_URL`; do not use a wildcard.

## Product and KYC images

Product photos are uploaded one at a time as binary streams (up to 5 MB each), not as base64 inside the product record. The API validates each file signature and stores the image either in `public/media` or in the public R2 bucket, depending on `MEDIA_STORAGE_PROVIDER`. PostgreSQL stores only the HTTPS URL, storage key, MIME type, size, checksum and provider reference in `teko_media_assets`; product rows keep URLs and asset IDs, never image bytes. Public R2 objects use immutable keys and the configured custom domain.

Seller shop logos use the same authenticated API upload endpoint, with a 1 MB limit. The API checks the seller's ownership of the shop, validates the image type and signature, stores the file according to `MEDIA_STORAGE_PROVIDER`, and saves the canonical HTTPS URL and media asset ID in the shop record. Replacing a logo leaves the previous file available until the existing staged-media cleanup confirms it is no longer referenced.

Keep `public/media` on persistent Plesk storage and include it in backups while it contains legacy copies or `MEDIA_STORAGE_PROVIDER=local`. Do not commit image files. If the hosting domain changes while local storage is active, set `MEDIA_PUBLIC_BASE_URL` to the new HTTPS origin.

KYC photos use a separate private directory outside the document root or the private R2 bucket. The app uploads each photo as a stream to private staging, then submits only the upload IDs with the KYC form. PostgreSQL stores private storage keys, checksums and file metadata; it deliberately does not store public KYC URLs or image bytes. Only the authenticated administrator file endpoint can read them. Keep the R2 KYC bucket private with no public domain. Keep `KYC_STORAGE_DIR` private and persistent while local copies remain; it accepts an absolute path or a path relative to the API application root. For the current Plesk layout use `../../../teko-kyc-private`.

### R2 migration and retained Plesk copies

The schema migration adds storage-provider and checksum metadata without storing image bytes in Supabase. Apply it with `npm run migrate` before deploying API code that reads those columns. Set the R2 environment variables only in Plesk; Replit Secrets do not reach the production API.

The migration command is deliberately staged and never deletes local files:

1. `npm run media:r2-migrate -- plan` reports database counts and total bytes.
2. `npm run media:r2-migrate -- copy` copies local public and KYC files to the matching R2 bucket, verifies object size and SHA-256, then marks each verified copy `local_r2`. Existing public URLs and reads remain on Plesk.
3. `npm run media:r2-migrate -- verify` checks all local and R2 copies without changing records.
4. `npm run media:r2-migrate -- activate` re-verifies the full set, updates storage references and public URLs in Supabase, and rewrites product/shop URL references. It does not delete Plesk files.

Pause image and KYC uploads during the final verification and activation; if uploads continue, rerun `copy` and `verify` before activation. After activation, set `MEDIA_STORAGE_PROVIDER=r2` and `KYC_STORAGE_PROVIDER=r2` in Plesk and restart the API. Keep the Plesk media directory and private KYC directory as backups until TEKO confirms the live images and authenticated KYC review work correctly. Normal account deletion and expired-file cleanup continue removing the corresponding verified R2 object and any retained Plesk duplicate.

The administrator can permanently delete Client and Vendeur accounts only after confirming the account email. The API rejects self-deletion and protects every account with the `Admin` role or an administrator record, even if the role fields disagree. Deletion removes account-owned data, seller/buyer orders and notifications, withdrawals, balance history, KYC records, device/security history, and referral rewards associated with the deleted account. Removing orders also removes them from other participants; removing referral rewards can lower the referrer's TEKO coin balance. Accounting entries needed by other accounts may remain without a direct link to the deleted account. A minimal administrative deletion event remains without the deleted account's email or ID. TEKO cannot erase records already held by external payment or messaging providers.

The deletion transaction queues associated public and private files before removing the account. It attempts file cleanup immediately; failed file removals remain in `teko_account_deletion_file_queue` for retry. Apply the additive schema update with `npm run migrate` before deploying this feature, and schedule `npm run kyc:cleanup` daily from the API application root so any deferred file cleanup is retried.

## Homepage banners and promotions

The administrator's **Bannières et promotions** page manages homepage banners separately from seller-paid TEKO Ads. The three original TEKO visuals in `assets/ads` are official banners, not sample campaigns; an administrator can import them into persistent Plesk media and then edit, reorder, enable, or disable them. Images are streamed to `public/media` and registered in `teko_media_assets`; the database stores banner metadata and asset references, never image bytes. Only `admins.manage` administrators can manage banners. External destinations must be HTTPS; internal destinations are restricted to supported TEKO screens. If all banner records are removed, the official import can be run again; it refuses to import while any banner remains configured.

The mobile app fetches active banners from `/v1/home-banners` on entry, when returning to the foreground, and every 60 seconds while the screen is open. The public response includes `hasConfiguredBanners`, derived from current banner rows and the audit history: an unconfigured carousel uses the three bundled official banners, while a configured but empty carousel remains empty so administrator deactivation or deletion is respected. Banners may be informational or link to a supported TEKO page/category/product/shop, open an in-app promotion, or navigate to an HTTPS URL. Start and end dates are optional; scheduled visibility is evaluated at read time. The last successful list stays visible during a temporary network failure. Public image filenames are immutable and use the existing native image cache. Impressions and clicks are deduplicated by short-lived event IDs; daily aggregates provide per-banner and global CTR. Event IDs are removed after 30 days, while aggregate statistics are retained.

Uploaded images that were never attached to a banner or icon preview, or became unreferenced after an asset was replaced, are removed by the existing staged-media cleanup after 24 hours.

## Countries, operators, and fees

Migration 15 seeds the existing runtime-settings table with the current TEKO configuration: Togo (XOF), Mixx by Yas and Moov Money, 3% buyer protection, 4% seller withdrawal fee, and 0% seller collection fee. The administrator can add countries in setup status without operators, add or remove operators, and mark entries active, inactive, or in maintenance. Inactive and setup entries are hidden from the mobile app; maintenance operators are shown as unavailable, and maintenance countries cannot be selected.

The public mobile configuration is served by `/v1/payment-config`. The API validates the active country, operator, operation type, configured amount limits, and fees again when an order or withdrawal is submitted. Each order and withdrawal stores the configuration version and applicable fee snapshot, so later changes do not rewrite history. Countries using currencies other than XOF can be prepared but cannot be activated until TEKO supports those currencies and seller balances.

Provider routes default to manual. The administrator can choose a provider separately for each active operator and flow in **Prestataires de paiement**. Gumbo+ and FeexPay routes stay unavailable until the server has all required credentials and a valid callback URL. Configuration changes affect new transactions only; they do not resend or reroute transactions already created.

### Gumbo+ pay-in and payout

Set these values only in the Plesk Node.js application environment:

- `GOMBO_PUBLIC_KEY` and `GOMBO_PRIVATE_KEY`: Gumbo+ API credentials for the intended test or production environment.
- `GOMBO_WEBHOOK_SECRET`: Gumbo+ callback-signing secret.
- `GOMBO_WEBHOOK_SECRET_NEXT`: optional next callback-signing secret during a documented secret-rotation window.
- `GOMBO_CALLBACK_URL`: the public HTTPS URL ending in `/v1/gomboplus/callback`. Add its hostname to GumboPlus **Développeurs > Webhooks > Domaines autorisés**.

Keep these values out of Replit client code, browser builds, Git, and chat. Replit Secrets are not shared with Plesk. The admin page reports whether API keys, webhook signing, and the callback URL are present, but never returns credential values. GumboPlus uses the same selected route for new deposits and withdrawals only when an administrator explicitly selects it.

For Turnstile, register the administrator panel hostname in Cloudflare and configure both key variables in Plesk. The API verifies each short-lived token with Cloudflare Siteverify and checks the expected action and panel hostname before creating a session or changing a wallet balance. Restart the Plesk Node.js application after changing either variable. Do not add the secret key to the admin bundle or Replit frontend environment.

Before enabling a route, verify the GumboPlus environment, operator support, callback allowlist, and merchant balance with the provider. TEKO maps Mixx by Yas to GumboPlus's `yas` operator code and Moov to `moov`. It stores the unique local transaction reference before calling GumboPlus and uses that exact reference for status checks and callbacks. It never retries an uncertain transaction with a new reference. The callback verifies the raw-body HMAC signature and timestamp, compares the provider amount with the TEKO amount, and handles duplicate deliveries idempotently. Administrators can check the provider status and inspect local/provider references in the private **Prestataires de paiement** panel.

An uncertain or failed payout remains `pending_review`; the seller balance stays reserved. TEKO releases that reservation only after an administrator rejects a payout that GumboPlus has confirmed as failed. A completed payout is recorded only after GumboPlus confirms completion. A seller cannot prepare or deliver a GumboPlus-paid order before the deposit is confirmed. Provider configuration and transaction metadata use the existing runtime-settings and transaction JSON fields, so this integration requires no schema migration.

### FeexPay pay-in and payout

Configure FeexPay only in the Plesk Node.js application environment:

- `FEEXPAY_API_KEY`: FeexPay REST API key for the selected environment.
- `FEEXPAY_SHOP_ID`: the shop identifier used in pay-in and payout requests.
- `FEEXPAY_MODE`: explicitly set to `sandbox` or `live`. Sandbox mode requires a FeexPay test key; a test key is rejected in live mode.
- `FEEXPAY_WEBHOOK_SECRET`: the FeexPay webhook signing secret.
- `FEEXPAY_CALLBACK_URL`: the exact public HTTPS API URL ending in `/v1/feexpay/callback`.

The API sends sandbox requests to `https://sandbox-api.feexpay.me` and live requests to `https://api-v2.feexpay.me`. Do not set custom API hosts. Configure the callback URL in FeexPay and allowlist the Plesk server's outbound IP for payouts. FeexPay's sandbox does not transfer real money; verify a test key and test phone flow before switching `FEEXPAY_MODE` to `live`.

TEKO supports FeexPay in Togo only: Mixx by Yas maps to `TOGOCOM TG`, and Moov maps to `MOOV TG`. The administrator selects FeexPay independently for each operator's pay-in and withdrawal route. Refund payouts use the currently configured withdrawal route and the provider's payout API; TEKO does not call a provider refund endpoint.

Every FeexPay creation request uses a server-generated idempotency key saved with the transaction. A status check replays an unresolved request only with the same key and identical request data, and only inside FeexPay's documented 48-hour idempotency period. After that period, an administrator must reconcile the transaction in FeexPay before any new operation. Webhooks require the signed raw body, delivery ID, event, and a timestamp within five minutes; TEKO then queries FeexPay's status endpoint, checks the provider reference and amount, and applies the status idempotently. Unknown or failed payouts remain `pending_review` with the seller balance reserved until an administrator confirms and resolves the provider outcome.

FeexPay credentials stay on Plesk and are never returned by the admin readiness endpoint. This provider uses existing transaction JSON fields and adds no database migration. API changes are not live until the Plesk deployment owner deploys the updated repository.

## Mobile app update policy

The administrator console stores Android/iOS update rules in `teko_runtime_settings` and serves the public policy from `/v1/app/update-policy`. The mobile app checks at launch and when it returns to the foreground, sends its native version/build headers, and opens the store URL configured in **Partage et liens** when one exists. A store URL is optional while testing; without one, the update screen still appears but its download button cannot open a store. Required rules also return HTTP `426 APP_UPDATE_REQUIRED` from authenticated mobile API calls until the reported version and build meet the configured minimum. This enforcement applies only to mobile user sessions, not the administrator console or its API sessions.

The v12 schema adds `teko_app_update_events` for de-duplicated installation states and 90-day retention. Apply the normal additive migration before using the version statistics page; the API health check remains compatible with schema v11 while the migration is pending.

Important current limits:

- The version/build values are read from the installed app but are client-reported. Google Play Integrity and Apple App Attest are not configured in the current native binaries, so a modified client could falsify those headers. The admin console labels this limitation.
- The current Expo client uses the configured Play Store/App Store links as fallback. Google Play's native Immediate/Flexible in-app update UI is not included in the Expo Go-compatible build.
- EAS Update is not enabled. Server policy and banner changes do not need OTA; a new store binary is required for native capabilities.
- Update banners are streamed to public `public/media` storage and referenced by asset ID. Never use this path for KYC or other private material.

For testing, a required rule can be enabled before the app is published; it can block older app versions, so scope the minimum values to the intended test and expect downloads to fail until a store URL exists. Before a public rollout, publish a TEKO binary that includes the update gate, confirm its real platform build number, configure the store links and minimum values, and run the v12 migration. Do not infer or guess production build numbers.

## Platform service controls

The **Contrôle de la plateforme** page writes the six service switches to the existing `platform_controls` runtime setting through the authenticated Plesk admin API. Only an administrator with `admins.manage` may change them. Every disabled service requires a reason; the Plesk API returns that reason in its service-unavailable response and blocks the corresponding write operation. Changes are recorded in the administrator audit log.

The mobile app refreshes public controls at startup, on foreground return, and when the relevant screen opens. It shows the configured reason for blocked sign-in, registration, orders, electronic payments, seller withdrawals, and referral actions. The API remains authoritative if an app is offline or has stale controls. Disabling electronic payments leaves cash on delivery separate; disabling purchases blocks new orders. Disabling login blocks new logins but does not revoke existing sessions. Historical records remain readable.

Migration 16 initializes the setting in the existing runtime-settings table. Do not apply a production migration or deploy Plesk API changes without the deployment owner’s approval.

Migration 17 sets a one-million-XOF default maximum for electronic payments only when no maximum was previously configured. Payment minimums remain unset until an administrator defines them. The admin payment page can change payment and seller-withdrawal minimums and maximums per operator; the API enforces those values for customer orders and seller withdrawals, and the mobile app displays the configured amount in a toast when a request is outside the limit. The data update runs once and does not overwrite limits changed later by an administrator.

## Customer service contact

The **Service client** page edits the public WhatsApp number, phone, email, optional HTTPS help site, one additional HTTPS contact link, opening hours, display name, and message. It stores the configuration in the existing `teko_runtime_settings` table under `support_contact`; no new database table or migration is required. Until an administrator saves new values, the public API retains the contact details already shown by TEKO.

The authenticated admin endpoints are `/v1/admin/support/contact` (read and update); only `admins.manage` can access them. The mobile contact screen reads `/v1/support/contact` whenever it opens and displays only configured contact methods. Every save is written to the administrator audit log. A Plesk API deployment is needed before these changes reach the live panel or mobile clients.

## Start and migrate

From the API directory:

```sh
npm install
npm run migrate
npm start
```

For Plesk, set the Node.js application root to the `artifacts/api-server/teko-api` directory inside the checked-out repository. Set the document root to that directory's `public` subdirectory and the startup file to `teko-api-server.js` (relative to the application root). Do not point the application root at a nonexistent top-level `server` directory: this repository keeps the Plesk API under `artifacts/api-server/teko-api`. Run `npm install`, `npm run migrate`, and `npm start` from that application root. Plesk supplies the listening `PORT`. The schema migration is additive and can be re-run; it does not drop existing data.

The latest additive migration is version 33. Migration 33 adds a separate administrator certification marker for shops; it does not replace or grant a paid certification subscription. It also adds audited shop detail/update actions, an administrator-only private lock that sellers cannot undo themselves, and reversible product removal that clears active cart/favorite references while preserving order history. Migration 32 permits a seller ad campaign to target a complete shop without a product ID; existing product campaigns and IDs remain unchanged. Migration 31 adds per-account trusted-device markers and associates push tokens with their device installation so revoking a device also stops its notifications. Device-session management uses the existing Plesk sessions and device registry; newly authenticated sessions cannot revoke other devices until they meet the server-side security age check. Migration 30 adds nullable custom permissions to administrator accounts, allowing explicit section-level access; custom administrators cannot manage other administrators, and Super Admin remains the only role with that authority. Migration 28 stores only the account's latest foreground location and consent/update timestamps, not a location history or background tracking. Migration 27 adds the daily TEKO AI request counter per seller. Migration 26 adds cart variants. Migration 25 shortens existing referral codes longer than eight characters once without changing existing referral relationships. Earlier migrations and their tables remain represented in the full idempotent schema. Run `npm run migrate` from the Plesk API application root before starting the new API code. The migration does not drop application data. Production migrations require the deployment owner's explicit authorization.

## Shop sharing and mobile deep links

The existing Expo app uses the Android package and iOS bundle ID `tg.teko.app`. It is configured to open verified HTTPS links on `share.myteko.africa/boutique/<shop-id>` directly on the existing public `SellerProfile` screen, including for visitors who are not signed in. The same Node API serves the browser fallback page, its TEKO Market icon, `/.well-known/assetlinks.json`, and `/.well-known/apple-app-site-association`; it returns only shops with `status = 'published'` and `visibility = 'public'`.

Before enabling sharing:

1. Point the `share` subdomain to the existing Plesk Node.js API application and configure a valid HTTPS certificate for `share.myteko.africa`. Route requests for that hostname to the same application root and startup file. DNS and the Plesk host mapping are external hosting settings; the API cannot create them.
2. Deploy the API code and run `npm run migrate` from `artifacts/api-server/teko-api` on Plesk to apply the latest migration (currently version 33).
3. In the administrator console, open **Partage et liens** and enter the actual Google Play and Apple App Store URLs, the Android app-signing SHA-256 fingerprint, and the Apple Developer Team ID. Use the Play App Signing certificate fingerprint, not an upload certificate. The existing package/bundle IDs should remain `tg.teko.app`.
4. Save the settings and enable sharing after the readiness checks pass. The Android and iOS association documents are generated from these saved values. Store URLs are not compiled into the mobile app. The optional default destination remains empty until the public TEKO website URL is known.
5. Build and publish the updated Android and iOS application. Associated-domain declarations are native build settings, so changing the share subdomain or app identifiers later requires a corresponding new mobile build. The current build is set to `share.myteko.africa`.

Generated share links use the shared HTTPS URL for both sellers and customers. If the app is not installed, the page offers the correct configured store. TEKO does not use an external deferred-link provider: after a manual installation, the person returns to and opens the original share link again. Share statistics are stored as daily aggregate counts per shop; raw visitor IP addresses are not stored for these counts.

## Telegram administrator bot

After the database migration and API deployment, create a bot with BotFather, add it to the administrator group as a group administrator, and set the four Telegram environment values above in Plesk. Use a random `TELEGRAM_WEBHOOK_SECRET` of at least 32 characters, using letters, numbers, `_` or `-`. The bot verifies the configured group ID and checks that each command sender is a group creator or administrator. Never store the token or webhook secret in source control or send them in chat.

From the Plesk API application root, run `npm run telegram:setup` once after setting the environment values. This registers the HTTPS webhook and the bot's French command menu. TEKO queues notifications in PostgreSQL and sends them from the API process with retries. `npm run telegram:dispatch` can be run manually or as a recovery task. Notifications are not sent until the bot token and group ID exist; earlier events remain in the TEKO audit/security history, not in a Telegram replay queue.

To verify a token and chat ID without displaying either value, run `npm run telegram:test`. It sends one fixed test message to the configured group. Run it in the same environment as the bot process; Replit Secrets are not automatically copied to Plesk.

Available group commands are `/help`, `/stats`, `/withdrawals`, `/withdrawals on <motif>`, `/withdrawals off <motif>`, `/ip_block <adresse> <motif>`, `/ip_unblock <adresse> <motif>`, `/confirm <code>` and `/cancel`. A state change first creates a five-minute confirmation code and must be confirmed by the same Telegram administrator in the same group. Each executed change is recorded in the administrator audit and security log. Telegram command audits identify the Telegram account and group; Telegram does not provide the administrator's real client IP or city, so those fields are not fabricated.

Security IP resolution ignores `X-Forwarded-For` unless the direct peer is listed in `TRUSTED_PROXY_IPS`. The default trusts loopback only. Configure the exact Plesk/reverse-proxy addresses in that setting before relying on IP blocks behind a proxy. City and country are recorded only from trusted proxy headers (`x-geo-city` / `x-geo-country` or Cloudflare's `cf-ipcity` / `cf-ipcountry`); the API does not request GPS or perform external geolocation. Application logs cover API-observed authentication, access-denied, rate-limit, IP-block and system events; they do not replace a Plesk/WAF or network-level DDoS/security log.

## Device security and fraud signals

The mobile app creates a random installation identifier and reports the supported OS, manufacturer/brand, model, OS version, app version/build, and whether the OS reports a physical device. The Plesk API associates an installation with authenticated accounts, records IP and approximate location from the trusted proxy, and updates first/last activity. The identifier is not a hardware ID or an authentication credential. Device sharing, account-creation velocity, repeated login failures, recent country changes, a low-weight client-reported simulator signal, and order velocity contribute to 0–100 account/order risk scores. High-risk events are stored in the admin security view and sent through the existing Telegram alert outbox. Scores are review signals; they do not automatically block accounts or orders.

The privacy notice discloses these signals. Detailed device/login events and their IP addresses are retained 90 days, risk assessments 180 days, and inactive device-account links 365 days. Add a daily Plesk scheduled task from the API application root:

```sh
npm run device-security:cleanup
```

Device and risk records are visible only to administrators with `security.read`. `expo-device` and `expo-application` provide device facts; no IMEI, serial number, or GPS is requested. Google Play Integrity and Apple App Attest remain unverified until their native client implementations, signed store builds, and server-side provider configuration are completed. The backend never treats a client-reported attestation result as verified.

Add a Plesk scheduled task that runs this command once per day from the API application root:

```sh
npm run certification:reminders
```

The task sends persisted in-app notifications and Expo push reminders five and two days before expiry, then marks expired subscriptions and removes their certification badge. Push reminders remain pending until the seller has registered an iOS or Android device. The API server itself does not run this schedule.

Add a second Plesk scheduled task that runs this command once per day from the API application root:

```sh
npm run seller:growth-reminders
```

This task checks each seller’s current account, shop, product, certification, advertising, and discount-code state before creating a reminder. It waits 24 hours after account creation before prompting for a first shop, or three hours after the seller opens an unfinished first-shop setup. It prompts to add products only when the shop has none, and only offers publishing, certification, advertising, or discount-code actions when their prerequisites are met and the seller has not already completed that action. In-app reminders are saved in `teko_notifications`; unread reminders also appear as one contextual pop-up in the seller dashboard. Push delivery retries are bounded and pending reminders expire after seven days. This task uses existing database tables and does not require a schema migration.

## Administrator console

The production React console is served by this Plesk Node.js app only on the host and private path in `RESPONSABLE_PANEL_URL`. Use a private path segment; a bare domain root or `/login` is rejected. If the URL ends in `/login`, it is the login page; otherwise the API app adds `/login` to the configured path. All other browser page paths return a neutral 404, including `/admin`. The app bundle stays outside `public`, and the Node server serves its hashed assets only to requests referred from the configured panel path.

The panel uses the existing `/v1/admin` API on the same Plesk server through a same-origin `/api/admin-proxy` adapter. It still checks `RESPONSABLE_EMAIL` and `RESPONSABLE_PASSWORD` server-side before administrator sign-in; the database-backed administrator roles and sessions remain authoritative. Never place any of these secret values in source code or the built frontend.

Build the production panel from the Plesk API application root after each Git deployment:

```sh
npm run build:admin
```

This command installs only the React console's workspace dependencies and writes the ignored bundle to `.teko-admin-build`. Keep the Plesk document root at `public`; do not copy `index.html` into that public directory. If the panel runs as a second Plesk Node.js application, point it at the same repository/application code, set `TEKO_BACKGROUND_JOBS_ENABLED=0` on the additional process, and keep the main API process as the only cleanup/Telegram worker. Add the panel subdomain as a host routed to this Node.js app; do not run the panel as a separate static site that bypasses the secret-path check.

The Replit preview console remains available for development under its artifact route. Its browser calls the Replit API proxy, which calls this Plesk API over HTTPS. Set `TEKO_PLESK_API_BASE_URL` on the Replit API service to the HTTPS origin only, for example `https://api.example.com` (no path, credentials, query, or fragment). The browser never receives the database URL or connects directly to PostgreSQL. Replit Secrets are not automatically copied to Plesk; set the corresponding Plesk environment values separately.

To create the first administrator, first register a separate TEKO account for the administrator. After deploying the API and applying the current migration, run this one-time command from the Plesk API application root:

```sh
npm run set-admin -- registered-email@example.com --confirm
```

This promotes that registered account to the initial `super_admin`. It does not create a password; sign in with the account's existing password. The command refuses to run after an administrator has already been created. Never expose it as a public API route or run it against production without an explicit operator decision.

Administrator roles are `super_admin`, `operations`, `finance`, `kyc_reviewer`, and `auditor`. Sessions are separate from seller/customer bearer sessions and expire after 24 hours. The private panel can restore the current session after a reload using a `Secure`, `HttpOnly`, `SameSite=Strict` cookie scoped to `/api/admin-proxy`; the session token is not persisted in browser storage. A missing, expired, or revoked session returns the administrator to login. The console only receives KYC files through an authenticated, no-store endpoint. Role enforcement remains on the Plesk API; hiding a button in the console is not authorization.

Provider routes default to manual and are selected by finance administrators per operator and flow. GumboPlus status callbacks and manual provider checks are the source of truth for automatic transactions. Uncertain payouts stay reserved in `pending_review`; other manually routed operations retain their existing confirmation process. The API stores distinct TEKO and provider references and never exposes provider credentials to the browser.

## Current API routes

- `GET /health`
- `GET /v1/catalog`
- `GET /v1/share/config`; `GET /v1/share/shops/:id`; `POST /v1/share/events`
- On the configured share host: `GET /boutique/:id`, `GET /teko-market-icon.png`, `GET /installer/android/:id`, `GET /installer/ios/:id`, and the Android/iOS association documents
- `POST /v1/auth/register`
- `POST /v1/auth/login`
- `POST /v1/auth/logout`
- `GET /v1/auth/me`
- `POST /v1/me/device`
- `POST /v1/auth/password`
- `GET /v1/bootstrap`
- `PATCH /v1/me`
- `GET|POST /v1/shops`; `PATCH /v1/shops/:id`
- `GET|POST /v1/products`; `PATCH|DELETE /v1/products/:id`; `PATCH /v1/products/:id/visibility`
- `POST /v1/seller/media?shopId=...` — authenticated binary upload for one public product photo
- `POST /v1/seller/kyc/files?kind=...` — authenticated binary upload for one private KYC photo
- `GET|POST /v1/products/:id/reviews`
- `GET /v1/cart`; `PUT|DELETE /v1/cart/:productId`
- `GET|POST /v1/orders`
- `POST /v1/orders/:id/status`
- `POST /v1/orders/:id/receipt`
- `POST /v1/admin/orders/:id/payment`
- `POST /v1/admin/auth/login`; `GET /v1/admin/auth/me`; `POST /v1/admin/auth/logout`
- `GET /v1/admin/dashboard`
- `GET /v1/admin/notifications`; `POST /v1/admin/notifications/:id/read`
- `GET /v1/admin/users`; `POST /v1/admin/users/:id/status`; `PATCH /v1/admin/users/:id/referral-code`
- `GET /v1/admin/user-referrals?userId=...` — finance-authorized referral team, role, and reward totals
- `GET /v1/admin/shops`; `POST /v1/admin/shops/:id/status`
- `GET /v1/admin/products`; `POST /v1/admin/products/:id/status`
- `GET /v1/admin/orders`
- `GET /v1/admin/finance`
- `GET /v1/admin/finance/transactions`
- `GET|POST /v1/admin/finance/withdrawal-accounts`
- `POST /v1/admin/finance/sellers/:sellerId/adjustments`
- `GET /v1/admin/security/events`
- `GET /v1/admin/security/devices`; `GET /v1/admin/security/device-events`; `GET /v1/admin/security/risks`
- `GET|POST /v1/admin/security/ip-blocks`; `POST /v1/admin/security/ip-blocks/:id/unblock`
- `GET|PUT /v1/admin/share/config`; `GET /v1/admin/share/stats`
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
- `POST /v1/auth/google` — verifies a Google ID token, signs in a linked account, or requests the missing phone, role, and optional referral code.
- `POST /api/sessions`; `GET /api/sessions/:customerToken`
- `POST /api/courier/:courierToken/location|stop`

Authentication uses TEKO-owned password hashes and opaque bearer sessions. Google ID tokens are verified server-side against the configured iOS and Android OAuth client IDs and must contain a verified email. New Google accounts choose a Client or Vendeur role and provide a phone number before TEKO creates the account. The Google account subject is stored separately from the email so future sign-ins use Google's stable account identifier. Public registration cannot create an Admin account.

Google authentication adds the nullable `teko_users.google_sub` column and its unique index in schema migration 23. Deploy the API package and apply the additive database migration before enabling Google sign-in in a released mobile build. Do not share or commit Android keystores, passwords, or Google OAuth client secrets.

Payment verification and refunds are recorded manually. No payment provider, webhook, or automatic payout is connected.

Certification subscriptions cost 5,000 F CFA per month. The client can create a persistent `pending_payment` record and view its history, but no payment is collected and the certification remains inactive until a payment is genuinely confirmed. The future verified payment callback must call `activateCertificationSubscription` from `teko-certification-subscriptions.js` inside a database transaction; that operation starts the paid month, updates the shop badge, and records an in-app notification and audit event. Do not expose an unverified activation route.

## Remote visual identity and native app icons

The admin console writes the `visual_identity_config` runtime setting through the Plesk API. The mobile app reads `/v1/app/visual-identity` on launch, when it returns to the foreground, and every 30 minutes. It reports installation ID, platform, app version/build, supported native icon IDs, applied icon, and configuration version to `/v1/app/visual-identity/report`. These reports are client telemetry and are not cryptographic proof of a device or app build.

An icon preview uploaded in the admin console is stored in public Plesk media and remains only a library preview. Native variants must be included in a new Android and/or iOS binary before the API allows that variant for the platform. Keep the current Android package and iOS bundle ID (`tg.teko.app`) and signing credentials unchanged. The app's existing green `assets/icon.png` remains the default. Final 1024 × 1024 square PNG files can later be placed at `artifacts/teko-market/assets/app-icons/variants/{black,white,special,promotional}.png`. The `withTekoAlternateIcons` Expo config plugin generates Android launcher densities and iOS alternate-icon asset catalogs during Prebuild/EAS Build.

Expo Go cannot change native launcher icons because it does not contain TEKO's custom module or native aliases. iOS delegates the actual change to `UIApplication.setAlternateIconName`, which can reject or constrain a change; do not promise silent behavior. No EAS Update channel, signing file, or build profile is added by this feature. Remote colors and home visual settings load from Plesk without a store release; colors are applied before the app's screens load on the next app launch, and the home hero image/tagline can refresh in the running app. The OS-level notification appearance remains controlled by the actual push payload and platform, not by this remote image setting.

## TEKO AI product copy

`POST /v1/seller/ai/product-content` accepts authenticated seller requests only. The API verifies shop ownership and that each uploaded media asset belongs to the same seller and shop before reading the image from Plesk storage. Usage is recorded per seller and UTC day in migration 27; invalid or foreign media is rejected before a Gemini request.

Configure these values only in the Plesk Node.js application's environment:

- `GEMINI_API_KEY`: Google AI Studio API key. Keep it server-side; the API sends it in an HTTP header and never returns or logs it.
- `TEKO_GEMINI_MODEL`: optional model override. The default is `gemini-3.5-flash-lite`, which Google's current model documentation lists as stable with image input and text output.
- `TEKO_AI_DAILY_LIMIT_PER_SELLER`: optional non-negative integer. A positive number sets the maximum daily requests for each seller; `0` disables generation. If unset, TEKO still records requests and applies burst rate limits, while Google's own project limits remain in force.

Create the key at `https://aistudio.google.com/apikey`, add the values under the Plesk Node.js environment settings, and restart the API after changing them. Each validated generation request counts toward TEKO's configured daily cap, including requests where Google returns an error. No mobile rebuild is needed for model or quota changes. Google controls free-tier availability and request limits for each project; TEKO does not promise a fixed free request count. Apply migration 27 on the intended development database before testing this endpoint. Do not run it against production without the deployment owner's explicit authorization.
