---
name: Startup splash loading
description: Startup branding and progress behavior while marketplace images load.
---

The startup splash should show only the TEKO logo and a progress bar tied to preloading images; do not show the app name, tagline, or loading caption. Open the app after the bar completes rather than using a timer-only animation.

**Why:** The user asked for marketplace images to load in the background during the progress bar, with the app appearing only after loading completes, and later requested a logo-only splash without text.

**How to apply:** Keep the logo and progress indicator; make progress represent asset-loading work and do not replace it with elapsed time alone.
