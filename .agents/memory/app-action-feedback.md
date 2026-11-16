---
name: App action feedback
description: Consistent feedback and confirmation dialogs across TEKO.
---

Routine successful actions should use a brief, non-blocking toast; suppress identical result messages triggered repeatedly in quick succession. Keep modals for destructive confirmations and errors that need acknowledgment. Copy/share actions should run once per tap, and a cancelled share should not trigger a fallback attempt.

**Why:** The user reported that a modal after every action interrupts use and that one copy action can produce repeated messages, while important confirmations still need to remain.

**How to apply:** Use the shared toast for ordinary success feedback. Use the shared modal for destructive confirmation and actionable errors, not for each copy, share, quantity, favorite, or routine save result.
