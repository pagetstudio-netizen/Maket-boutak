---
name: Email-based account access
description: TEKO registration and sign-in use email as the account credential.
---

Use email for TEKO registration, sign-in, and password recovery. Keep phone number separate as marketplace contact information.

**Why:** the user changed account registration and sign-in to email while phone remains useful for marketplace contact flows.

**How to apply:** normalize email addresses before credential lookup and duplicate checks; do not treat phone as the login identifier.
