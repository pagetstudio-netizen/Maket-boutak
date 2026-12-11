---
name: Customer payment history
description: Requirements for the customer-facing history of order payment transactions.
---

Show only transactions belonging to the signed-in customer. Every payment reference must start with `TekoMarket`; details should identify the order, date, method, payment status, and total amount, and let the customer copy the reference to share with TEKO. Keep pending and unverified states explicit rather than implying payment success.

**Why:** The user wants customers to provide TEKO with a precise payment reference and transaction details when an order payment is pending or needs review.

**How to apply:** When adding payment records or screens, preserve customer ownership filtering, create TekoMarket-prefixed references for new orders, and retain the actual payment state.
