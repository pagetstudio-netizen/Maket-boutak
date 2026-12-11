---
name: App action feedback
description: Consistent feedback and confirmation dialogs across TEKO.
---

Success, error, warning, and information results should use the screenshot-style dismissible toast with a colored status icon and progress bar. Do not show a toast when a product is added to the cart. Keep modals for destructive confirmations and suppress identical result messages triggered repeatedly in quick succession. Copy/share actions should run once per tap, and a cancelled share should not trigger a fallback attempt.

**Why:** The user chose the screenshot-style toast for app feedback but asked not to show it when adding products to the cart. Destructive confirmations still need to remain explicit.

**How to apply:** Route ordinary action results, including errors, through the shared toast. Suppress add-to-cart feedback; retain the shared modal for explicit confirmations.
