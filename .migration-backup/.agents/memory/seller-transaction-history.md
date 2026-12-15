---
name: Seller transaction history
description: Presentation and status semantics for the seller payment-history screen.
---

The seller transaction-history page should reuse the seller Orders screen’s header, search, status tabs, and card design, while leaving the existing Orders screen unchanged. Keep transaction detail fields and existing seller payment data intact. Use payment-specific filters: all, pending, available, needs verification, and refunded. Do not classify unverified payments as cancelled.

**Why:** The user explicitly asked for the transaction-history page to follow the existing Orders experience without altering Orders, and payment status must not be misrepresented.

**How to apply:** Reuse established seller-history components and map filters to the current payment status logic; do not add withdrawal history unless separately requested.
