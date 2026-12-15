---
name: Order and transaction references
description: Display format for customer and seller order and payment references.
---

Persist unique business references with distinct types and UTC dates: `TEKO-CMD-YYYYMMDD-XXXXX` for orders, `TEKO-TXN-YYYYMMDD-XXXXX` for transactions, `TEKO-PAY-YYYYMMDD-XXXXX` for payments, and `TEKO-REF-YYYYMMDD-XXXXX` for refunds. Use the same stored reference in customer, seller, admin API, notification, history, and receipt surfaces. Keep internal database IDs unchanged for API relationships and navigation.

**Why:** On 2026-12-15 the user replaced the older generic TKOE/TKT display format with professional, typed, dated references that are unique and stable across every interface.

**How to apply:** Generate references on the server inside the same database transaction as the associated record, backfill existing records with an additive migration, enforce uniqueness in PostgreSQL, and use the shared formatter for legacy responses until migration is applied.
