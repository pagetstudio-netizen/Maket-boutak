---
name: Consistent back navigation
description: TEKO's shared return-button appearance across seller and client screens.
---

Use the shared chevron-back control from the Statistics screen as the return control across app pages, except the seller orders and seller statistics pages. Keep arrows used for forward actions, carousels, and scrolling distinct.

**Why:** the user asked for one recognizable return icon across navigation, and specified that the seller orders and statistics pages should remain untouched.

**How to apply:** Use the shared BackButton for custom headers and override native stack back buttons with it. Preserve the existing seller orders and statistics headers, and keep forward, action, and carousel controls separate.
