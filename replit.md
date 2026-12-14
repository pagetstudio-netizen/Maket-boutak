# TEKO on Replit

This is the imported React Native / Expo application. Keep its existing structure and stack.

## Run

- Runtime: Node.js 22 (the package requires Node >=22.13).
- Install dependencies with `npm ci`.
- Press **Run** to launch the **TEKO** workflow, or run `BROWSER=none npm run web` in the Replit shell. `BROWSER=none` prevents Expo from trying to launch a desktop browser on the server.
- Expo serves the web preview on port 5000, listening on the LAN interface for Replit's proxy.
- For native development, use `npm start` and connect a compatible Expo Go client. Native-device access may require an Expo tunnel or another reachable network connection; the browser preview does not validate iOS/Android.

## Current scope

The Expo client uses the Plesk API for authentication, public catalog, customer cart/favorites/follows/orders/reports/reviews, seller shops/products/codes/withdrawals, seller KYC submissions and certification subscriptions, device push-token registration, referrals, account settings, and order status changes. The API is in `server/`; it connects directly to Supabase PostgreSQL through server-only `SUPABASE_DATABASE_URL`, uses the bundled Supabase CA certificate, and keeps RLS enabled without public policies. Never expose the database URL to the mobile or web client.

The deployed API at `https://api.sendavapay.com` was verified to return a healthy database connection. The client URL defaults to this API and can be overridden with `EXPO_PUBLIC_API_BASE_URL`. Payment verification, refunds, and seller payouts remain manual. Public seller-media uploads and secure digital-product delivery are not connected. Seller KYC documents are stored privately on the API host, never on the public media host; see `server/KYC.md` for required Plesk configuration and migration steps. Administrator review APIs exist, but there is no KYC administration screen yet.

Web support uses React Native Web with the same application entry point; no separate web app or framework migration was introduced.

Expo may report that its optional desktop React Native DevTools cannot launch because a system library is missing. This does not prevent the web preview from running; use the browser's developer tools for web debugging. The splash animation also reports a web-only warning and falls back to JavaScript animation.
