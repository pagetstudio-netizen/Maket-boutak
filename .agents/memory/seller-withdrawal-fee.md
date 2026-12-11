---
name: Seller withdrawal fee
description: The fee calculation and seller payout display for withdrawal requests.
---

Deduct 4% from the gross amount the seller enters. The gross amount reduces available balance; show the 4% fee and net amount the seller will receive, and retain both values on the request. Round fees to the nearest whole FCFA.

From the seller dashboard, opening withdrawal with no saved withdrawal account should show a bottom-anchored reminder using the supplied artwork. Its action links the withdrawal account; call it a “compte de retrait,” not a bank card.

**Why:** The user chose fee deduction rather than adding fees on top of the requested payout and supplied a reference for the missing-account reminder.

**How to apply:** Use this rule for every seller withdrawal request; integer FCFA amounts require a consistent rounding rule. Show the reminder only when no account is saved, and do not change the separate buyer payment-protection fee.
