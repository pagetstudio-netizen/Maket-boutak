---
name: TEKO connected-device security
description: User-approved session-age restriction for disconnecting other TEKO devices.
---

A signed-in session must be at least five days old before it can disconnect other devices from the account. A newer session may still see the device list, but the API must refuse device revocation and return a generic security message without exposing the five-day threshold in the app.

**Why:** The user clarified this rule to prevent a recently accessed account session from immediately disconnecting devices that were already signed in.

**How to apply:** Enforce the age check server-side using the current session's creation timestamp. Do not display the threshold as a page notice; show only a generic message after a blocked attempt.
