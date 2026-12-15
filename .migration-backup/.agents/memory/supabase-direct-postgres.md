---
name: Supabase direct PostgreSQL backend
description: The user’s chosen database and hosting architecture for TEKO.
---

TEKO should connect through a Node.js API hosted on the user’s Plesk domain. The API connects directly to Supabase PostgreSQL with a server-side database URL. Do not use Supabase Auth; implement TEKO account authentication in the API. Keep application data out of local-only state and keep the database URL out of the client app.

**Why:** The user explicitly chose the Supabase Database URL, `api.sendavapay.com` for testing, and later plans to move the API to another host/domain.

**How to apply:** Use `SUPABASE_DATABASE_URL` only in server environments. Treat this as production data: use additive migrations, never reset or drop existing data without separate approval, and validate TLS before connecting. Bundle Supabase's root CA with the Plesk API and use certificate verification; the pooler rejected the default trust chain, so never work around it by disabling TLS verification.
