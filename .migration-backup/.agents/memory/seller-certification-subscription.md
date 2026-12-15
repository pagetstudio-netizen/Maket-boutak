---
name: Seller certification subscription
description: Product rules for monthly seller certification, payment activation, expiry, and reminders.
---

The seller certification subscription costs 5,000 F CFA per month. A subscription stays inactive until payment is genuinely confirmed; preparing a pending subscription must not grant a certification badge. Send remote push reminders five and two days before expiry. If the seller does not renew, remove the certification badge from the client-facing profile at expiry.

**Why:** the user deferred payment-provider integration but wants the subscription lifecycle and reminders ready first.

**How to apply:** keep payment integrations separate from subscription state. Start each paid month only after a verified provider confirmation, keep subscription history, and hide expired certification even before a daily cleanup job runs.
