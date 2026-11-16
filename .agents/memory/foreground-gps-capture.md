---
name: Foreground GPS capture
description: User-confirmed behavior of TEKO's checkout location flow.
---

The user tested the checkout GPS capture and confirmed that it detects a position.

Every checkout must collect a buyer location before the purchase can continue. Present a bottom sheet on entry with manual address/landmark entry or a user-initiated GPS option.

**Why:** The user requires checkout location before any purchase and wants an explicit choice between typing a place and detecting the current position.

**How to apply:** Keep location access foreground-only and request it only after a clear user action. Block purchase until a manual address or detected position is confirmed. Do not store or hard-code the user's coordinates.
