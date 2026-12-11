---
name: App action feedback
description: Consistent feedback and confirmation dialogs across TEKO.
---

Success, error, warning, and information results, including adding a product to the cart, should use the screenshot-style dismissible toast with a colored status icon and progress bar. Keep modals for destructive confirmations and suppress identical result messages triggered repeatedly in quick succession. Copy/share actions should run once per tap, and a cancelled share should not trigger a fallback attempt.

**Why:** The user chose the screenshot-style toast for app feedback and later explicitly asked to restore it after adding products to the cart. Destructive confirmations still need to remain explicit.

**How to apply:** Route ordinary action results, including errors and add-to-cart actions, through the shared toast; retain the shared modal for explicit confirmations.
