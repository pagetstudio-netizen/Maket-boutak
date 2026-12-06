---
name: Offline connectivity screen
description: TEKO's app-wide behavior when the device loses network connectivity.
---

When the device loses its network connection, cover the app with a full-screen offline page and keep the navigation tree mounted. Restore the user's current screen automatically when connectivity returns, and provide a manual retry action.

**Why:** The user asked for a page to appear when there is no internet connection. Keeping navigation mounted avoids losing the current route while the connection is down.

**How to apply:** Put global offline handling around the app navigation, not inside individual screens. Keep network recovery automatic and make sure the offline UI does not depend on remote assets.
