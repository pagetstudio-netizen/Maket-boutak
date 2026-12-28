---
name: KYC document duplicate detection
description: Privacy constraints for detecting repeated identity documents in TEKO seller verification.
---

Detect duplicate KYC documents using the document-number HMAC fingerprint. Never expose the raw document number or the HMAC in client-facing APIs, UI, or logs; surface only a privacy-safe match signal to authorized administrators.

**Why:** the user explicitly clarified that duplicate detection must be based on the identity-document number without exposing its clear value in the code.

**How to apply:** reuse the existing HMAC fingerprint for matching, and return only booleans, counts, timestamps, or dossier references to the authorized admin panel.
