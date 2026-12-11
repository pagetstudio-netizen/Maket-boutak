---
name: Notifications before backend
description: TEKO notification behavior while remote delivery and review services are disconnected.
---

Until TEKO's backend and database are connected, notifications can be stored in the current app session and delivered locally to the current device only. Do not imply that another seller's phone received an alert; cross-device push requires recipient token registration and server delivery.

Order creation is not payment verification. Keep buyer and seller messages clear that payment remains unverified until a real payment event arrives. A buyer's confirmed receipt can notify the seller locally, but funds must never be released without that explicit confirmation.

Campaign expiration can use a scheduled local device notification when permission is granted. KYC approvals/rejections and advertising rejections must come from a trusted administrator review event; never fabricate a decision to trigger a notification.

**Why:** The user asked TEKO to support local notifications while the database is pending and wants seller notices for orders, buyer receipt confirmation, KYC decisions, and advertising events.

**How to apply:** Use the local notification transport for events known to the current app session. Add remote delivery only after a backend can securely associate accounts, shops, devices, and verified event status.
