---
name: Startup splash loading
description: Startup branding and progress behavior while marketplace images load.
---

The startup splash should show TEKO branding and a progress bar tied to preloading images; open the app after the bar completes rather than using a timer-only animation.

**Why:** The user asked for marketplace images to load in the background during the progress bar, with the app appearing only after loading completes.

**How to apply:** When changing the startup screen, make progress represent asset-loading work and do not replace it with elapsed time alone.
