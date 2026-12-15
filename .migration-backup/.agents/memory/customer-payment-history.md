---
name: Customer payment history
description: Requirements for the customer-facing history of order payment transactions.
---

Show only transactions belonging to the signed-in customer. Display the stored `TEKO-PAY` payment and `TEKO-TXN` transaction references; details should identify the matching `TEKO-CMD` order reference and any `TEKO-REF` refund reference, date, method, payment status, and total amount, and let the customer copy the payment reference to share with TEKO. Keep pending and unverified states explicit rather than implying payment success.

**Why:** The user wants customers to provide TEKO with clear, distinct, dated payment references and transaction details when an order payment is pending or needs review. The 2026-12-15 format change supersedes the former TKT/TKOE scheme.

**How to apply:** When adding payment records or screens, preserve customer ownership filtering, display the persisted typed references linked to their order/refund, and retain the actual payment state.
