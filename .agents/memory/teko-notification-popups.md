---
name: TEKO notification pop-up frequency
description: Product rule for the number of times an administrator-created pop-up can appear to one recipient.
---

Each administrator-created pop-up may be displayed to a recipient at most twice. The count persists across logouts and sign-ins.

Action buttons may target a registered TEKO screen or a credential-free HTTPS URL. The mobile app resolves internal routes through an explicit allowlist and opens HTTPS links through the operating system, which may launch an associated app or a browser. Never accept arbitrary schemes such as `javascript:` from notification data.

**Why:** The product owner explicitly requested a first and second display, not a new display on every account reconnection.

**How to apply:** Keep the count server-owned and persistent per recipient and campaign. Do not reset it when a user signs in again. Validate button destinations on the server and enforce role-appropriate internal pages in the app.
