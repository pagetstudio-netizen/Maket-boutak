---
name: Welcome entry screen
description: TEKO's screenshot-matched first screen for unauthenticated users.
---

Unauthenticated sessions start on the supplied TEKO welcome layout with its provided shopping illustration. Keep the text, green curves, colors, and placement faithful to the reference. The “allons-y” button replaces the welcome route with the seller dashboard; authenticated users start at their role home.

**Why:** The user requested an exact reproduction of the provided welcome mockup and later changed the button destination from authentication to the seller dashboard.

**How to apply:** Do not add extra copy or decoration to the welcome screen. Route the CTA to the existing `Vendeur` screen and use existing app user state for startup routing rather than inventing a new authentication provider.
