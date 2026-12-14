---
name: Customer payment history
description: Requirements for the customer-facing history of order payment transactions.
---

Show only transactions belonging to the signed-in customer. Display payment references with the `TKT` prefix; details should identify the matching `TKOE` order reference, date, method, payment status, and total amount, and let the customer copy the reference to share with TEKO. Keep pending and unverified states explicit rather than implying payment success.

**Why:** The user wants customers to provide TEKO with a clear, distinct payment reference and transaction details when an order payment is pending or needs review.

**How to apply:** When adding payment records or screens, preserve customer ownership filtering, display TKT-prefixed payment references linked to TKOE order references, and retain the actual payment state.
