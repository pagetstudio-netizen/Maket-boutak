---
name: Notification delivery
description: Distinguishes persisted account notifications, local device alerts, and cross-device push delivery.
---

Read account notifications from the TEKO API and persist read status there. Local app events may appear in the current session, but do not present them as notifications delivered to another device. Cross-device push still requires device-token registration and a server delivery service.

KYC approvals or rejections and advertising rejections must come from trusted administrator decisions; never fabricate them to trigger a notification.

**Why:** The API now stores account notifications, while device push delivery remains a separate capability and must not be implied by in-app notification cards.

**How to apply:** Refresh persisted notifications when the notification center opens, save read state through the API, and reserve native push for verified server events.
