---
name: Foreground GPS capture
description: User-confirmed behavior of TEKO's checkout location flow.
---

The user tested the checkout GPS capture and confirmed that it detects a position.

**Why:** The user verified the location flow in their app.

**How to apply:** Keep location access foreground-only and request it only after a clear user action. Do not store or hard-code the user's coordinates.
