# TEKO Marketplace

TEKO is a marketplace with a customer mobile app, a seller workspace, a Plesk-hosted API, and a separate web administration console.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the Replit API proxy (port 5000)
- `pnpm --filter @workspace/teko-admin run dev` — run the administration console
- `pnpm --filter @workspace/teko-market run dev` — run the Expo marketplace app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- The admin console needs the server-side `TEKO_PLESK_API_BASE_URL` to reach the Plesk API. Without it, the console reports the service as unavailable.
- Keep `RESPONSABLE_PANEL_URL` in Replit Secrets; administration is served only on its configured HTTPS host and private path. Do not expose an admin route in the Replit preview, and never put the private path in browser code. Do not rename it with a `VITE_` prefix.
- Never put database connection strings, admin passwords, or session secrets in client code or committed files.

## Stack

- pnpm workspaces, Node.js, TypeScript
- Mobile app: Expo / React Native
- Administration console: React + Vite
- Replit API: Express, OpenAPI, generated Orval clients and Zod schemas
- TEKO production API: Node.js service on Plesk, connected to Supabase-hosted PostgreSQL
- API contract: `lib/api-spec/openapi.yaml`

## Where things live

- `artifacts/teko-market/` — customer and seller mobile experience.
- `artifacts/teko-admin/` — administrator console source; its production build is served from Plesk only at the host and private path in `RESPONSABLE_PANEL_URL`.
- `artifacts/api-server/src/routes/admin-proxy.ts` — allowlisted server-to-server bridge to the Plesk API.
- `artifacts/api-server/teko-api/` — Plesk API source, additive SQL schema, migration and operational notes.
- `lib/api-spec/openapi.yaml` — source contract; regenerate shared clients after changes.
- `lib/api-client-react/` and `lib/api-zod/` — generated API clients and validators; do not edit generated files directly.

## Architecture decisions

- The Plesk API is the source of truth for TEKO marketplace accounts and records. Do not replace it with the Replit workspace database.
- The Replit API server proxies the admin console to Plesk; the browser must never connect to Supabase PostgreSQL.
- Production admin hosting reads `RESPONSABLE_PANEL_URL`, `RESPONSABLE_EMAIL`, and `RESPONSABLE_PASSWORD` from the Plesk environment. Never put their values or the private panel path in source files or build output.
- The Plesk Node server serves the admin SPA only beneath the configured secret path and provides the same-origin `/api/admin-proxy` adapter. Keep its generated bundle outside `public` and rebuild it after each Git deployment.
- The admin console uses separate administrator sessions and roles. Provisioning the first administrator is a one-time Plesk operation; do not run it during local development.
- Payment-provider routes default to manual and are selected by operator and flow in the private admin panel. Keep provider keys on the Plesk API only; never retry an uncertain transaction with a new idempotency key or reference. Confirm provider status before releasing payout reservations or advancing an automatically paid order.
- Order, transaction, payment, and refund references are generated and stored by the API, not reconstructed from database IDs in the apps.

## Product

Customers discover and buy marketplace products, sellers manage shops and orders, and administrators review marketplace operations, payments, KYC, withdrawals, certifications, reports, and audit events.

- Seller growth reminders must match the current account and shop state; do not recommend an action the seller has already completed.

## User preferences

- Do not expose internal KYC duplicate-detection language in seller-facing UI.
- For TEKO mobile issues, verify the native Android/iOS app; the browser preview is not a substitute.

## Gotchas

- Do not run the Plesk migration or first-administrator setup against production without the user's explicit request.
- Plesk deployment is connected to the Git repository's `main` branch; API changes are not live until the user deploys them there.
- Treat KYC documents as private; fetch them through the authenticated admin file endpoint and do not expose public URLs.
- Keep Plesk API credentials and database URLs in the respective environment's secret manager, never in source control or client bundles.

## Pointers

- See `.agents/memory/teko-api-boundary.md` for the durable API/database boundary.
- See `artifacts/api-server/teko-api/README.md` for Plesk setup and migration instructions.
- See the `pnpm-workspace` skill for workspace structure and package details.
