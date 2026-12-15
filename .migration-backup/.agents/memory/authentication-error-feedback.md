---
name: Authentication error feedback
description: Error presentation rules for login and registration screens.
---

Show validation and authentication errors on the login and registration screens through the shared toast feedback only; do not render duplicate inline error text. API failures should use the toast already emitted by the authentication actions.

**Why:** The user asked to remove redundant error text from the login and registration forms because the toast already presents the same error.

**How to apply:** Keep validation and error reporting active, but route it through `showActionFeedback` and leave the fields unobstructed.
