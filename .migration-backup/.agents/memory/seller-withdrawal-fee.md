---
name: Seller withdrawal fee
description: The fee calculation and seller payout display for withdrawal requests.
---

Deduct 4% from the gross amount the seller enters. The gross amount reduces available balance; retain the fee and net amount on the request and show them in transaction history. Round fees to the nearest whole FCFA. Seller withdrawal amounts must be from 500 through 1,000,000 FCFA, inclusive. Keep the withdrawal modal minimal: no balance, KYC, fee, or explanatory text blocks.

From the seller dashboard, opening withdrawal with no saved withdrawal account should show a bottom-anchored reminder using the supplied artwork. Its action links the withdrawal account; call it a “compte de retrait,” not a bank card.

The dashboard withdrawal action should open a modal directly. With a saved account, show the amount and selectable saved accounts without asking for name or phone again; use the saved operator’s logo. Keep Mixx by Yas and Moov Money as the supported operators. Account setup returns to the seller dashboard.

**Why:** The user chose fee deduction rather than adding fees on top of the requested payout and supplied a reference for the missing-account reminder.

**How to apply:** Use these rules for every seller withdrawal request; integer FCFA amounts require a consistent rounding rule. Show the reminder only when no account is saved, and do not change the separate buyer payment-protection fee.
