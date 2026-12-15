---
name: Notification delivery
description: Distinguishes persisted account notifications, local device alerts, and cross-device push delivery.
---

Read account notifications from the TEKO API and persist read status there. Never add client-local items to the account notification center or use local scheduled alerts as a substitute for remote push. Cross-device push requires registered Expo device tokens and server delivery after the authoritative event is stored.

KYC approvals or rejections and advertising rejections must come from trusted administrator decisions; never fabricate them to trigger a notification.

**Why:** The user expects production notifications rather than local substitutes. The database-backed notification record and the push delivery are separate operations, and one must not be presented as the other.

**How to apply:** Refresh persisted notifications when the notification center opens, save read state through the API, and send push only from trusted server events after commit. A Plesk API source change does not affect production until deployed to that API host.
