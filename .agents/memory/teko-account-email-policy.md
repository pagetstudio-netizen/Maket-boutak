---
name: TEKO account email policy
description: Current allowed email providers and deferred mailbox verification for client and seller accounts.
---

Client and seller registration and sign-in accept Gmail and iCloud addresses, including established provider aliases. OTP and mailbox-ownership verification are deliberately deferred.

**Why:** The user asked to accept Gmail and iCloud for now and explicitly said not to integrate OTP yet.

**How to apply:** Keep frontend checks and Plesk API checks aligned. A provider-domain check does not prove that the mailbox exists; add providers or OTP only when the user asks.
