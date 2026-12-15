---
name: App action feedback
description: Consistent feedback and confirmation dialogs across TEKO.
---

Success, error, warning, and information results, including adding a product to the cart, should use the screenshot-style dismissible toast with a colored status icon and progress bar. Keep modals for destructive confirmations and suppress identical result messages triggered repeatedly in quick succession. Copy/share actions should run once per tap, and a cancelled share should not trigger a fallback attempt.

Position the shared toast below the app header rather than close to the top edge.

**Why:** The user chose the screenshot-style toast for app feedback, asked to restore it after adding products to the cart, and asked for notifications to appear lower on the screen.

**How to apply:** Route ordinary action results, including errors and add-to-cart actions, through the shared toast; retain the shared modal for explicit confirmations and keep the toast below the header.
