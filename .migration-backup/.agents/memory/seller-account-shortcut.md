---
name: Seller account shortcut
description: Shared user shortcut and action menu in seller-page headers.
---

Show a plain user icon without a green background beside the screen title in seller-page headers except Dashboard, Statistics, and the new-product creation form. Keep it on the product edit form. Opening it offers shortcuts to Invite and Settings.

**Why:** the user clarified that the icon belongs on the same top line as the page title, not in a separate row above the content, should not appear on the seller dashboard, and should be hidden while creating a product.

**How to apply:** Use the native navigation header's right slot when that header is visible; on custom-header seller pages, place the icon beside the page title. Keep it off Dashboard, Statistics, and new-product creation, and route its menu to Invite and Settings.
