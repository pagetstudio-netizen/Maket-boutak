---
name: Consistent back navigation
description: TEKO's shared return-button appearance across seller and client screens.
---

Use the shared chevron-back control across app pages. Position return buttons slightly inside the screen edge and closer to their titles, while keeping the seller statistics button position unchanged. Keep arrows used for forward actions, carousels, and scrolling distinct.

**Why:** the user asked for one recognizable return icon across navigation and later requested a small inward shift on all pages except seller statistics.

**How to apply:** Use the shared BackButton for custom headers and override native stack back buttons with it. Preserve the original button position on seller statistics, and keep forward, action, and carousel controls separate.
