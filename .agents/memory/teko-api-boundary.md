---
name: TEKO Plesk API boundary
description: Product constraint for backend hosting, authentication, and database access.
---

Use the existing Plesk-hosted Node API for TEKO customer/seller clients and future app surfaces. The Node API owns the direct Supabase PostgreSQL connection and TEKO account authentication. Never expose `SUPABASE_DATABASE_URL` to clients, replace the database or authentication model, or bypass TLS certificate verification. Treat schema changes as additive and do not reset or drop existing data without explicit approval.

**Why:** The user selected this architecture and explicitly required it to remain in place during the multi-artifact migration.

**How to apply:** When adding or changing TEKO clients or server features, extend the API boundary and preserve its authentication, TLS, and existing data.
